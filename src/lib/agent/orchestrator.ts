import type { AgentContext, AgentEvent, AgentInput } from "./types";
import type { TraceStep, ChatMessage } from "@/lib/types";
import type { NeutralMsg } from "@/lib/llm/shared";
import { llmChat, llmConfigured } from "@/lib/llm/provider";
import { buildSystemPrompt } from "./prompts";
import { TOOLS, executeTool, missingFields } from "./tools";
import { getFarm, upsertFarm, appendMessages } from "@/lib/memory/store";
import { runDeterministic } from "./fallback";

const MAX_ITERATIONS = 8;

export async function runAgent(input: AgentInput, emit: (e: AgentEvent) => void): Promise<void> {
  const farmId = input.farmId;
  let rec = await getFarm(farmId);
  if (!rec) rec = await upsertFarm(farmId, {});

  const ctx: AgentContext = {
    farmId,
    profile: rec.profile,
    artifacts: {},
    trace: [],
    traceIndex: 0,
    emit,
  };

  emit({ type: "profile", profile: ctx.profile, missingFields: missingFields(ctx.profile) });

  try {
    if (!llmConfigured()) {
      trace(ctx, {
        type: "info",
        label: "No LLM key set — running the deterministic agronomy engine (add OPENAI_API_KEY or GEMINI_API_KEY for conversational reasoning).",
      });
      const answer = await runDeterministic(input.message, ctx);
      emit({ type: "answer", text: answer });
      await persist(farmId, input.message, answer);
      emit({ type: "done" });
      return;
    }

    const answer = await runLlmLoop(input, ctx);
    emit({ type: "answer", text: answer });
    await persist(farmId, input.message, answer);
    emit({ type: "done" });
  } catch (err: any) {
    trace(ctx, { type: "error", label: `Agent error: ${err?.message || err}` });
    // Best-effort deterministic recovery so the demo never dead-ends.
    try {
      const answer = await runDeterministic(input.message, ctx);
      emit({ type: "answer", text: answer });
      await persist(farmId, input.message, answer);
    } catch {
      emit({
        type: "answer",
        text: `⚠️ I hit an error: ${err?.message || err}. Please check your API key in .env.local and try again.`,
      });
    }
    emit({ type: "done" });
  }
}

async function runLlmLoop(input: AgentInput, ctx: AgentContext): Promise<string> {
  const rec = await getFarm(ctx.farmId);
  const history: NeutralMsg[] = (rec?.messages ?? []).slice(-16).map((m) => ({
    role: m.role === "assistant" ? "assistant" : "user",
    content: m.content,
  }));
  const messages: NeutralMsg[] = [...history, { role: "user", content: input.message }];

  let finalText = "";
  for (let i = 0; i < MAX_ITERATIONS; i++) {
    const system = buildSystemPrompt(ctx.profile);
    const t0 = Date.now();
    const res = await llmChat(system, messages, TOOLS, 0.3);
    trace(ctx, {
      type: "llm",
      label:
        res.toolCalls.length > 0
          ? `LLM decided to call ${res.toolCalls.length} tool(s): ${res.toolCalls.map((f) => f.name).join(", ")}`
          : "LLM produced the final answer",
      durationMs: Date.now() - t0,
      result: res.usage,
    });

    if (res.toolCalls.length === 0) {
      finalText = res.text || "…";
      break;
    }

    // Record the assistant's tool-call turn.
    messages.push({ role: "assistant", content: res.text || undefined, toolCalls: res.toolCalls });

    for (const tc of res.toolCalls) {
      const s0 = Date.now();
      const callStep = trace(ctx, { type: "tool_call", tool: tc.name, label: `Calling ${tc.name}`, params: tc.args });
      let result: unknown;
      let ok = true;
      try {
        result = await executeTool(tc.name, tc.args, ctx);
        if (result && typeof result === "object" && "error" in (result as any)) ok = false;
      } catch (e: any) {
        result = { error: e?.message || String(e) };
        ok = false;
      }
      callStep.durationMs = Date.now() - s0;
      callStep.ok = ok;
      trace(ctx, { type: "tool_result", tool: tc.name, label: `${tc.name} returned`, result, ok, durationMs: Date.now() - s0 });
      messages.push({ role: "tool", toolCallId: tc.id, name: tc.name, content: wrap(result) });
    }

    if (i === MAX_ITERATIONS - 1) {
      finalText = "I've gathered the data (see the trace). Ask me to continue and I'll finish the plan.";
    }
  }

  return finalText;
}

/** Tool responses must be a JSON object for both providers. */
function wrap(result: unknown): Record<string, unknown> {
  if (result && typeof result === "object" && !Array.isArray(result)) return result as Record<string, unknown>;
  return { result };
}

function trace(ctx: AgentContext, partial: Partial<TraceStep> & { type: TraceStep["type"]; label: string }): TraceStep {
  const step: TraceStep = { id: `t${ctx.traceIndex}`, index: ctx.traceIndex++, startedAt: Date.now(), ...partial };
  ctx.trace.push(step);
  ctx.emit({ type: "trace", step });
  return step;
}

async function persist(farmId: string, userMsg: string, answer: string): Promise<void> {
  const msgs: ChatMessage[] = [
    { role: "user", content: userMsg },
    { role: "assistant", content: answer },
  ];
  await appendMessages(farmId, msgs);
}
