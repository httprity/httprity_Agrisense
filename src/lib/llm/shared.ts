// ─────────────────────────────────────────────────────────────────────────────
// Provider-neutral LLM types shared by the OpenAI and Gemini adapters.
// The orchestrator speaks ONLY these types; each adapter translates to its own
// wire format. This is what makes AgriSense provider-agnostic.
// ─────────────────────────────────────────────────────────────────────────────

export interface NeutralToolCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

export type NeutralMsg =
  | { role: "user"; content: string }
  | { role: "assistant"; content?: string; toolCalls?: NeutralToolCall[] }
  | { role: "tool"; toolCallId: string; name: string; content: Record<string, unknown> };

export interface ChatResult {
  text: string;
  toolCalls: NeutralToolCall[];
  usage?: { promptTokens?: number; totalTokens?: number };
}

// JSON-Schema-ish tool definition (lowercase types — OpenAI-native; converted
// to Gemini's uppercase enum by toGeminiSchema).
export interface ToolDef {
  name: string;
  description: string;
  parameters: {
    type: "object";
    properties: Record<string, any>;
    required?: string[];
  };
}

// Recursively convert a lowercase JSON schema to Gemini's uppercase Type enum.
const TYPE_MAP: Record<string, string> = {
  object: "OBJECT",
  string: "STRING",
  number: "NUMBER",
  integer: "INTEGER",
  boolean: "BOOLEAN",
  array: "ARRAY",
};

export function toGeminiSchema(schema: any): any {
  if (!schema || typeof schema !== "object") return schema;
  const out: any = {};
  for (const [k, v] of Object.entries(schema)) {
    if (k === "type" && typeof v === "string") out[k] = TYPE_MAP[v] ?? v.toUpperCase();
    else if (k === "properties" && v && typeof v === "object") {
      out.properties = Object.fromEntries(Object.entries(v).map(([pk, pv]) => [pk, toGeminiSchema(pv)]));
    } else if (k === "items") out.items = toGeminiSchema(v);
    else out[k] = v;
  }
  return out;
}
