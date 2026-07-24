// ─────────────────────────────────────────────────────────────────────────────
// LLM provider router. Auto-detects the active provider and exposes ONE surface
// (chat / embed / vision) to the rest of the app, so the agent is truly
// provider-agnostic. Preference: explicit LLM_PROVIDER env → OpenAI (best
// function-calling) → Gemini (free fallback).
// ─────────────────────────────────────────────────────────────────────────────

import type { NeutralMsg, ChatResult, ToolDef } from "./shared";
import { openaiConfigured, openaiChat, openaiEmbed, openaiVision, openaiModel, openaiEmbedModel, openaiVisionModel } from "./openai";
import { geminiConfigured, geminiChat, geminiEmbed, geminiVision, geminiModel, geminiEmbedModel } from "./gemini";

export type Provider = "openai" | "gemini";

export function activeProvider(): Provider | null {
  const forced = process.env.LLM_PROVIDER?.trim().toLowerCase();
  if (forced === "openai") return openaiConfigured() ? "openai" : null;
  if (forced === "gemini") return geminiConfigured() ? "gemini" : null;
  if (openaiConfigured()) return "openai";
  if (geminiConfigured()) return "gemini";
  return null;
}

export function llmConfigured(): boolean {
  return activeProvider() !== null;
}

export function chatModelName(): string {
  const p = activeProvider();
  return p === "openai" ? openaiModel() : p === "gemini" ? geminiModel() : (process.env.OPENAI_MODEL || "gpt-4o");
}

export function embedProviderInfo(): { available: boolean; model: string } {
  const p = activeProvider();
  if (p === "openai") return { available: true, model: openaiEmbedModel() };
  if (p === "gemini") return { available: true, model: geminiEmbedModel() };
  return { available: false, model: "" };
}

export function visionInfo(): { available: boolean; model: string; provider: Provider | null } {
  const p = activeProvider();
  if (p === "openai") return { available: true, model: openaiVisionModel(), provider: "openai" };
  if (p === "gemini") return { available: true, model: geminiModel(), provider: "gemini" };
  return { available: false, model: "", provider: null };
}

export async function llmChat(system: string, messages: NeutralMsg[], tools: ToolDef[], temperature = 0.3): Promise<ChatResult> {
  const p = activeProvider();
  if (p === "openai") return openaiChat(system, messages, tools, temperature);
  if (p === "gemini") return geminiChat(system, messages, tools, temperature);
  throw new Error("No LLM provider configured. Set OPENAI_API_KEY or GEMINI_API_KEY in .env.local.");
}

export async function llmEmbed(texts: string[]): Promise<number[][]> {
  const p = activeProvider();
  if (p === "openai") return openaiEmbed(texts);
  if (p === "gemini") return geminiEmbed(texts);
  throw new Error("No embedding provider configured.");
}

export async function llmVision(base64: string, mimeType: string, prompt: string): Promise<string> {
  const p = activeProvider();
  if (p === "openai") return openaiVision(base64, mimeType, prompt);
  if (p === "gemini") return geminiVision(base64, mimeType, prompt);
  throw new Error("No vision provider configured. Set OPENAI_API_KEY (gpt-4o) or GEMINI_API_KEY.");
}
