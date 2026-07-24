// ─────────────────────────────────────────────────────────────────────────────
// Google Gemini adapter — direct REST (no SDK). Speaks the provider-neutral
// interface from shared.ts: chat with function-calling, embeddings, and vision.
// Free tier via Google AI Studio (https://aistudio.google.com/apikey).
// ─────────────────────────────────────────────────────────────────────────────

import type { NeutralMsg, ChatResult, ToolDef } from "./shared";
import { toGeminiSchema } from "./shared";

const BASE = "https://generativelanguage.googleapis.com/v1beta";

interface GeminiPart {
  text?: string;
  functionCall?: { name: string; args: Record<string, unknown> };
  functionResponse?: { name: string; response: Record<string, unknown> };
  inlineData?: { mimeType: string; data: string };
}
interface GeminiContent {
  role: "user" | "model" | "function";
  parts: GeminiPart[];
}

// Gemini v1beta accepts tool responses under role "function"; some deployments
// only accept "user". We try "function" and transparently fall back.
let FN_ROLE: "function" | "user" = "function";

export function geminiConfigured(): boolean {
  return !!process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 10;
}
function apiKey(): string {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) throw new Error("GEMINI_API_KEY is not set.");
  return key;
}
export function geminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
}
export function geminiEmbedModel(): string {
  return process.env.GEMINI_EMBED_MODEL?.trim() || "gemini-embedding-001";
}

async function postJson(url: string, body: unknown, timeoutMs = 45000): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
      cache: "no-store",
    });
    const raw = await res.text();
    let data: any;
    try {
      data = raw ? JSON.parse(raw) : {};
    } catch {
      throw new Error(`Gemini returned non-JSON (HTTP ${res.status}): ${raw.slice(0, 300)}`);
    }
    if (!res.ok) throw new Error(`Gemini API error: ${data?.error?.message || `HTTP ${res.status}`}`);
    return data;
  } finally {
    clearTimeout(timer);
  }
}

function toContents(messages: NeutralMsg[]): GeminiContent[] {
  const out: GeminiContent[] = [];
  for (const m of messages) {
    if (m.role === "user") out.push({ role: "user", parts: [{ text: m.content }] });
    else if (m.role === "assistant") {
      const parts: GeminiPart[] = [];
      if (m.content) parts.push({ text: m.content });
      for (const tc of m.toolCalls ?? []) parts.push({ functionCall: { name: tc.name, args: tc.args } });
      out.push({ role: "model", parts: parts.length ? parts : [{ text: "" }] });
    } else {
      out.push({ role: FN_ROLE, parts: [{ functionResponse: { name: m.name, response: m.content } }] });
    }
  }
  return out;
}

function toGeminiTools(tools: ToolDef[]) {
  return tools.map((t) => ({
    name: t.name,
    description: t.description,
    parameters: toGeminiSchema(t.parameters),
  }));
}

export async function geminiChat(
  system: string,
  messages: NeutralMsg[],
  tools: ToolDef[],
  temperature = 0.3,
): Promise<ChatResult> {
  const call = async () => {
    const body: any = {
      contents: toContents(messages),
      systemInstruction: { parts: [{ text: system }] },
      generationConfig: { temperature, maxOutputTokens: 2048 },
    };
    if (tools.length) {
      body.tools = [{ functionDeclarations: toGeminiTools(tools) }];
      body.toolConfig = { functionCallingConfig: { mode: "AUTO" } };
    }
    return postJson(`${BASE}/models/${geminiModel()}:generateContent?key=${apiKey()}`, body);
  };

  let data: any;
  try {
    data = await call();
  } catch (err: any) {
    if (/role/i.test(String(err?.message)) && FN_ROLE === "function") {
      FN_ROLE = "user";
      data = await call();
    } else throw err;
  }

  const parts: GeminiPart[] = data?.candidates?.[0]?.content?.parts ?? [];
  const text = parts.map((p) => p.text).filter(Boolean).join("").trim();
  const toolCalls = parts
    .filter((p) => p.functionCall)
    .map((p, i) => ({ id: `call_${i}`, name: p.functionCall!.name, args: p.functionCall!.args || {} }));
  return {
    text,
    toolCalls,
    usage: { promptTokens: data?.usageMetadata?.promptTokenCount, totalTokens: data?.usageMetadata?.totalTokenCount },
  };
}

export async function geminiEmbed(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  const model = geminiEmbedModel();
  const body = {
    requests: texts.map((t) => ({ model: `models/${model}`, content: { parts: [{ text: t }] } })),
  };
  const data = await postJson(`${BASE}/models/${model}:batchEmbedContents?key=${apiKey()}`, body);
  return (data?.embeddings ?? []).map((e: any) => e.values as number[]);
}

/** Vision: analyze an image (base64) and return the model's text (expected JSON). */
export async function geminiVision(base64: string, mimeType: string, prompt: string): Promise<string> {
  const body = {
    contents: [
      { role: "user", parts: [{ inlineData: { mimeType, data: base64 } }, { text: prompt }] },
    ],
    generationConfig: { temperature: 0.2, maxOutputTokens: 1024, responseMimeType: "application/json" },
  };
  const data = await postJson(`${BASE}/models/${geminiModel()}:generateContent?key=${apiKey()}`, body);
  const parts = data?.candidates?.[0]?.content?.parts ?? [];
  return parts.map((p: any) => p.text).filter(Boolean).join("").trim();
}
