// ─────────────────────────────────────────────────────────────────────────────
// OpenAI adapter — direct REST (Chat Completions). Speaks the provider-neutral
// interface from shared.ts: chat with function-calling, embeddings, and vision.
// OpenAI's function-calling is the most battle-tested, so it's the preferred
// driver for the agent loop when an OPENAI_API_KEY is present.
// ─────────────────────────────────────────────────────────────────────────────

import type { NeutralMsg, ChatResult, ToolDef } from "./shared";

const BASE = "https://api.openai.com/v1";

export function openaiConfigured(): boolean {
  return !!process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY.trim().length > 20;
}
function apiKey(): string {
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) throw new Error("OPENAI_API_KEY is not set.");
  return key;
}
export function openaiModel(): string {
  return process.env.OPENAI_MODEL?.trim() || "gpt-4o";
}
export function openaiEmbedModel(): string {
  return process.env.OPENAI_EMBED_MODEL?.trim() || "text-embedding-3-small";
}
export function openaiVisionModel(): string {
  return process.env.OPENAI_VISION_MODEL?.trim() || openaiModel();
}

async function post(path: string, body: unknown, timeoutMs = 60000): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${BASE}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey()}` },
      body: JSON.stringify(body),
      signal: controller.signal,
      cache: "no-store",
    });
    const raw = await res.text();
    let data: any;
    try {
      data = raw ? JSON.parse(raw) : {};
    } catch {
      throw new Error(`OpenAI returned non-JSON (HTTP ${res.status}): ${raw.slice(0, 300)}`);
    }
    if (!res.ok) throw new Error(`OpenAI API error: ${data?.error?.message || `HTTP ${res.status}`}`);
    return data;
  } finally {
    clearTimeout(timer);
  }
}

function toMessages(system: string, messages: NeutralMsg[]): any[] {
  const out: any[] = [{ role: "system", content: system }];
  for (const m of messages) {
    if (m.role === "user") out.push({ role: "user", content: m.content });
    else if (m.role === "assistant") {
      const msg: any = { role: "assistant", content: m.content ?? "" };
      if (m.toolCalls && m.toolCalls.length) {
        msg.content = m.content ?? null;
        msg.tool_calls = m.toolCalls.map((tc) => ({
          id: tc.id,
          type: "function",
          function: { name: tc.name, arguments: JSON.stringify(tc.args ?? {}) },
        }));
      }
      out.push(msg);
    } else {
      out.push({ role: "tool", tool_call_id: m.toolCallId, content: JSON.stringify(m.content) });
    }
  }
  return out;
}

export async function openaiChat(
  system: string,
  messages: NeutralMsg[],
  tools: ToolDef[],
  temperature = 0.3,
): Promise<ChatResult> {
  const body: any = {
    model: openaiModel(),
    messages: toMessages(system, messages),
    temperature,
  };
  if (tools.length) {
    body.tools = tools.map((t) => ({ type: "function", function: t }));
    body.tool_choice = "auto";
  }
  const data = await post("/chat/completions", body);
  const message = data?.choices?.[0]?.message ?? {};
  const toolCalls = (message.tool_calls ?? []).map((tc: any) => {
    let args: Record<string, unknown> = {};
    try {
      args = tc.function?.arguments ? JSON.parse(tc.function.arguments) : {};
    } catch {
      args = {};
    }
    return { id: tc.id, name: tc.function?.name, args };
  });
  return {
    text: (message.content ?? "").trim(),
    toolCalls,
    usage: { promptTokens: data?.usage?.prompt_tokens, totalTokens: data?.usage?.total_tokens },
  };
}

export async function openaiEmbed(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  const data = await post("/embeddings", { model: openaiEmbedModel(), input: texts });
  return (data?.data ?? []).map((d: any) => d.embedding as number[]);
}

/** Vision: analyze an image (base64) and return the model's text (expected JSON). */
export async function openaiVision(base64: string, mimeType: string, prompt: string): Promise<string> {
  const body = {
    model: openaiVisionModel(),
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: prompt },
          { type: "image_url", image_url: { url: `data:${mimeType};base64,${base64}` } },
        ],
      },
    ],
    temperature: 0.2,
    max_tokens: 1024,
    response_format: { type: "json_object" },
  };
  const data = await post("/chat/completions", body);
  return (data?.choices?.[0]?.message?.content ?? "").trim();
}
