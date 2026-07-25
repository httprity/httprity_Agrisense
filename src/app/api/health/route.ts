import { NextResponse } from "next/server";
import { activeProvider, chatModelName, visionInfo, llmConfigured } from "@/lib/llm/provider";
import { ragStatus } from "@/lib/rag/retriever";
import { bdappsMode } from "@/lib/bdapps/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/health — surfaces which capabilities are live (used by the UI banner).
export async function GET() {
  let rag = { chunks: 0, docs: 0, semantic: false };
  try {
    rag = await ragStatus();
  } catch {
    /* ignore */
  }
  const vision = visionInfo();
  return NextResponse.json({
    llm: {
      configured: llmConfigured(),
      provider: activeProvider(),
      model: chatModelName(),
    },
    rag: {
      ...rag,
      mode: rag.semantic ? "hybrid (BM25 + embeddings)" : "lexical (BM25)",
    },
    weather: { provider: "Open-Meteo", keyRequired: false },
    // bdappsMode() reports "live" only when credentials are actually configured,
    // so a half-set BDAPPS_MODE can never make the banner claim a live gateway.
    bdapps: { mode: bdappsMode() },
    vision: { available: vision.available, model: vision.available ? `${vision.provider}:${vision.model}` : null },
  });
}
