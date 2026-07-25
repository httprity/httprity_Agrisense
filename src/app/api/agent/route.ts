import { runAgent } from "@/lib/agent/orchestrator";
import type { AgentEvent, Lang, PresentationMode } from "@/lib/agent/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// POST /api/agent  { farmId, message }
// Streams newline-delimited JSON events: trace steps, artifacts, profile, answer.
export async function POST(req: Request) {
  const { farmId, message, lang, mode } = await req.json().catch(() => ({}));
  if (!farmId || typeof message !== "string") {
    return new Response(JSON.stringify({ error: "farmId and message are required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }
  const language: Lang = lang === "bn" || lang === "both" ? lang : "en";
  // Presentation only — the tool pipeline is identical whatever the mode.
  // "judge" is a retired mode; treat any legacy value as the detailed view.
  const presentation: PresentationMode =
    mode === "detailed" || mode === "judge" ? "detailed" : "farmer";

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const emit = (event: AgentEvent) => {
        try {
          controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
        } catch {
          /* stream already closed */
        }
      };
      try {
        await runAgent({ farmId, message, lang: language, mode: presentation }, emit);
      } catch (err: any) {
        emit({ type: "error", message: err?.message || String(err) });
        emit({ type: "done" });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
