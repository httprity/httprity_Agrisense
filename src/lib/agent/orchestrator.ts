import type { AgentContext, AgentEvent, AgentInput } from "./types";
import type { TraceStep, ChatMessage } from "@/lib/types";
import type { NeutralMsg } from "@/lib/llm/shared";
import { llmChat, llmConfigured } from "@/lib/llm/provider";
import { buildSystemPrompt } from "./prompts";
import { synthesisDirective } from "./presentation";
import { TOOLS, executeTool, missingFields } from "./tools";
import { getFarm, upsertFarm, appendMessages, saveArtifacts } from "@/lib/memory/store";
import { CROPS } from "@/data/crops";
import { extractProfile } from "./extract";
import { runDeterministic } from "./fallback";

const MAX_ITERATIONS = 8;

export async function runAgent(input: AgentInput, emit: (e: AgentEvent) => void): Promise<void> {
  const farmId = input.farmId;
  let rec = await getFarm(farmId);
  if (!rec) rec = await upsertFarm(farmId, {});

  const ctx: AgentContext = {
    farmId,
    runId: "r" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    lang: input.lang ?? "en",
    mode: input.mode ?? "farmer",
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
      await persist(ctx, input.message, answer);
      emit({ type: "done" });
      return;
    }

    const answer = await runLlmLoop(input, ctx);
    emit({ type: "answer", text: answer });
    await persist(ctx, input.message, answer);
    emit({ type: "done" });
  } catch (err: any) {
    trace(ctx, { type: "error", label: `Agent error: ${err?.message || err}` });
    // Best-effort deterministic recovery so the demo never dead-ends.
    try {
      const answer = await runDeterministic(input.message, ctx);
      emit({ type: "answer", text: answer });
      await persist(ctx, input.message, answer);
    } catch {
      emit({
        type: "answer",
        text: `⚠️ I hit an error: ${err?.message || err}. Please check your API key in .env.local and try again.`,
      });
    }
    emit({ type: "done" });
  }
}

// Tools the LLM may still call AFTER the core pipeline has run this turn —
// the mandatory pipeline itself is code-controlled and never re-delegated.
const OPTIONAL_TOOL_NAMES = new Set([
  "simulate_scenario",
  "market_intel",
  "find_suppliers",
  "bdapps_checkout",
]);

async function runLlmLoop(input: AgentInput, ctx: AgentContext): Promise<string> {
  // Deterministic pre-extraction (English + Bengali) so the profile is captured
  // even when the model is conservative about tool-calling — especially in Bengali.
  const patch = extractProfile(input.message);
  if (Object.keys(patch).length > 0) {
    await runToolStep(ctx, "update_farm_profile", patch as Record<string, unknown>);
  }

  const rec = await getFarm(ctx.farmId);
  // Restore the previously selected crop across turns/sessions, then let an
  // explicit crop mention in this message override it.
  const prevSelected = (rec?.artifacts as any)?.selectedCropId;
  if (typeof prevSelected === "string" && !ctx.chosenCropId) ctx.chosenCropId = prevSelected;
  setChosenCropFromMessage(ctx, input.message);

  const history: NeutralMsg[] = (rec?.messages ?? []).slice(-16).map((m) => ({
    role: m.role === "assistant" ? "assistant" : "user",
    content: m.content,
  }));
  const messages: NeutralMsg[] = [...history, { role: "user", content: input.message }];

  // Phase 1 — if the profile is already complete, run the GUARANTEED critical
  // path FIRST, in fixed order: weather → retrieval → ranking → selected crop →
  // plan + financials + fertilizer + pests. Retrieval always precedes ranking.
  let pipelineRan = false;
  if (missingFields(ctx.profile).length === 0) {
    pipelineRan = await ensureCorePipeline(ctx);
  }

  // Phase 2 — conversational LLM turn(s). If the pipeline already ran, the model
  // may only call OPTIONAL tools (scenario / market / suppliers / payment);
  // otherwise it drives intake follow-ups with the full toolset.
  const tools = pipelineRan ? TOOLS.filter((t) => OPTIONAL_TOOL_NAMES.has(t.name)) : TOOLS;
  const suffix = pipelineRan
    ? "\n\n## This turn\nThe core analysis (weather, retrieval, crop ranking, season plan, financials, fertilizer, pest risk) has ALREADY been computed this turn by the system. Do NOT try to redo it. Only call a tool if the farmer's message asks for a scenario, market advice, suppliers, or a payment; otherwise reply with one short sentence (a full grounded answer is composed automatically)."
    : "";
  let finalText = await toolLoop(ctx, messages, tools, suffix);

  // Phase 3 — the profile may have become complete during the conversation
  // (follow-up answers); backfill the pipeline now. Idempotent.
  if (!pipelineRan && missingFields(ctx.profile).length === 0) {
    pipelineRan = await ensureCorePipeline(ctx);
  }

  // Phase 4 — synthesize the farmer-facing answer over ALL computed artifacts
  // (so RAG + real numbers feed the answer), pinned to the selected crop.
  if (pipelineRan || (missingFields(ctx.profile).length === 0 && Object.keys(ctx.artifacts).length > 0)) {
    finalText = await synthesize(ctx, input.message);
  }

  return finalText;
}

/** The interactive LLM tool loop. Returns the model's text answer. */
async function toolLoop(
  ctx: AgentContext,
  messages: NeutralMsg[],
  tools = TOOLS,
  systemSuffix = "",
): Promise<string> {
  let finalText = "";
  for (let i = 0; i < MAX_ITERATIONS; i++) {
    const system = buildSystemPrompt(ctx.profile, ctx.lang, ctx.mode) + systemSuffix;
    const t0 = Date.now();
    const res = await llmChat(system, messages, tools, 0.3);
    trace(ctx, {
      type: "llm",
      label:
        res.toolCalls.length > 0
          ? `LLM decided to call ${res.toolCalls.length} tool(s): ${res.toolCalls.map((f) => f.name).join(", ")}`
          : "LLM produced a message",
      durationMs: Date.now() - t0,
      result: res.usage,
    });

    if (res.toolCalls.length === 0) {
      finalText = res.text || "…";
      break;
    }

    messages.push({ role: "assistant", content: res.text || undefined, toolCalls: res.toolCalls });
    for (const tc of res.toolCalls) {
      const result = await runToolStep(ctx, tc.name, tc.args);
      messages.push({ role: "tool", toolCallId: tc.id, name: tc.name, content: wrap(result) });
    }

    if (i === MAX_ITERATIONS - 1) {
      finalText = "I've gathered the data (see the trace).";
    }
  }
  return finalText;
}

/** Run a single tool with full trace instrumentation (call + result). */
async function runToolStep(ctx: AgentContext, tool: string, args: Record<string, unknown>): Promise<unknown> {
  const s0 = Date.now();
  const callStep = trace(ctx, { type: "tool_call", tool, label: `Calling ${tool}`, params: args });
  let result: unknown;
  let ok = true;
  try {
    result = await executeTool(tool, args, ctx);
    if (result && typeof result === "object" && "error" in (result as any)) ok = false;
  } catch (e: any) {
    result = { error: e?.message || String(e) };
    ok = false;
  }
  callStep.durationMs = Date.now() - s0;
  callStep.ok = ok;
  trace(ctx, { type: "tool_result", tool, label: `${tool} returned`, result, ok, durationMs: Date.now() - s0 });
  return result;
}

/**
 * Force every mandatory step that hasn't run yet, in the fixed judged order:
 * weather → retrieval → ranking → plan/financials/fertilizer/pests.
 * If retrieval runs in this pass, the ranking is (re)computed AFTER it so the
 * crop ranking is always downstream of retrieval, never ahead of it.
 * Returns true if any step ran.
 */
async function ensureCorePipeline(ctx: AgentContext): Promise<boolean> {
  let added = false;
  const need = (k: string) => ctx.artifacts[k] == null;
  const run = async (tool: string, args: Record<string, unknown>) => {
    await runToolStep(ctx, tool, args);
    added = true;
  };

  if (need("weather") && ctx.profile.location) await run("get_weather", {});

  let retrievalJustRan = false;
  if (need("retrieval")) {
    await run("search_knowledge_base", { query: kbQuery(ctx) });
    retrievalJustRan = true;
  }
  // Ranking must be computed after retrieval within the run.
  if (need("recommendations") || retrievalJustRan) await run("recommend_crops", {});

  const cropId = ctx.chosenCropId ?? ctx.recommendations?.[0]?.crop.id;
  if (cropId) {
    ctx.chosenCropId = cropId;
    if (need("seasonPlan")) await run("create_season_plan", { cropId });
    if (need("financials")) await run("compute_financials", { cropId });
    if (need("fertilizer")) await run("fertilizer_schedule", { cropId });
    if (need("pests")) await run("assess_pest_risk", { cropId });
  }
  return added;
}

function kbQuery(ctx: AgentContext): string {
  const p = ctx.profile;
  return `${p.targetSeason ?? ""} ${p.soilType ?? ""} soil crop selection, fertilizer and pest management`.trim();
}

/** If the farmer named a specific crop, honour it as the chosen crop. */
function setChosenCropFromMessage(ctx: AgentContext, message: string): void {
  const lower = message.toLowerCase();
  const hit = CROPS.find(
    (c) => lower.includes(c.name.toLowerCase()) || lower.includes(c.id.replace(/-/g, " ")) || (c.localName && message.includes(c.localName)),
  );
  if (hit) ctx.chosenCropId = hit.id;
}

/** Final synthesis: the LLM writes the farmer answer over the computed results. */
async function synthesize(ctx: AgentContext, userMessage: string): Promise<string> {
  const selected = ctx.chosenCropId ? CROPS.find((c) => c.id === ctx.chosenCropId) : undefined;
  const digest = buildDigest(ctx);
  const area = ctx.profile.farmSizeAcres ?? 1;
  const pin = selected
    ? `\n\n## Authoritative selected crop\nThe selected crop is **${selected.name}** and the entire plan below (calendar, financials, fertilizer, pests) is computed for it. Your answer MUST present ${selected.name} as the recommendation — do NOT switch to or promote any other crop as the primary choice, even if another candidate shows higher profit; the ranking already weighed profit against suitability and risk. You may mention runners-up only as alternatives.\nAll cost/revenue/profit figures in the results are TOTALS for the whole ${area}-acre plot — never describe them as "per acre" unless a line is explicitly labelled per-acre.`
    : "";
  // The digest below is identical in every presentation mode — only the writing
  // instructions differ, so the same computed numbers reach the farmer either way.
  const system = buildSystemPrompt(ctx.profile, ctx.lang, ctx.mode) + synthesisDirective(ctx.mode) + pin;
  const t0 = Date.now();
  const res = await llmChat(
    system,
    [{ role: "user", content: `${userMessage}\n\n[COMPUTED RESULTS — ground your answer in these]\n${digest}` }],
    [],
    0.35,
  );
  trace(ctx, { type: "llm", label: "LLM synthesized the final answer from the computed results", durationMs: Date.now() - t0, result: res.usage });

  let answer = res.text || "Here is your plan — see the dashboard for the full breakdown.";
  // Post-synthesis consistency check: the answer must name the selected crop.
  if (selected && !answer.toLowerCase().includes(selected.name.toLowerCase())) {
    trace(ctx, { type: "info", label: `Consistency check: answer did not name the selected crop (${selected.name}) — prefixing it.` });
    answer = `**Selected crop: ${selected.name}${selected.localName ? ` (${selected.localName})` : ""}**\n\n` + answer;
  }
  return answer;
}

/** Compact, readable digest of the computed artifacts for the synthesis prompt. */
function buildDigest(ctx: AgentContext): string {
  const a = ctx.artifacts as any;
  const parts: string[] = [];
  const selected = ctx.chosenCropId ? CROPS.find((c) => c.id === ctx.chosenCropId) : undefined;
  if (selected) parts.push(`SELECTED CROP (authoritative): ${selected.name}`);
  if (a.weather) {
    const w = a.weather;
    const cached = typeof w.source === "string" && w.source.includes("CACHED");
    parts.push(
      `WEATHER (${w.source}): now ${w.current.temperatureC}°C; next 7d ${w.summary.totalRainMm7d}mm rain, ${w.summary.avgTMinC}-${w.summary.avgTMaxC}°C; heavy-rain days: ${w.summary.heavyRainDays.join(", ") || "none"}.` +
        (cached ? " NOTE: this forecast is CACHED (the live service was unreachable) — tell the farmer the weather figures are from the last successful fetch, not live right now." : ""),
    );
  } else {
    // No live forecast this run (lookup failed, or planting is beyond the
    // forecast horizon). The advice below rests on long-term seasonal norms, and
    // the farmer must be told that — presenting a norm as a forecast would be a
    // fabricated forecast, which the brief forbids.
    parts.push(
      `WEATHER: **NO LIVE FORECAST AVAILABLE this run.** Every temperature/rainfall figure below comes from long-term SEASONAL NORMS, not a forecast. You MUST say so explicitly in your answer — e.g. "I could not reach the live weather service, so this uses typical ${ctx.profile.targetSeason ?? "season"} weather" — and you must NOT describe any number as a forecast, as "expected this week", or as what the weather "will" do.`,
    );
  }
  if (a.retrieval) {
    parts.push(
      `KNOWLEDGE BASE (${a.retrieval.mode} RAG) — cite these:\n` +
        a.retrieval.passages.map((p: any) => `• [${p.source}] ${p.title}: ${p.text}`).join("\n"),
    );
  }
  if (a.recommendations) {
    parts.push(
      "CROP RANKING:\n" +
        a.recommendations
          .slice(0, 4)
          .map((r: any) => `• ${r.crop.name} — ${r.suitabilityScore}/100 (${r.suitabilityLabel}), ${r.riskLevel} risk, ~৳${r.roughProfitBdtPerAcre}/acre. Reasons: ${r.reasons.join(" ")}${r.warnings.length ? " Warnings: " + r.warnings.join(" ") : ""}`)
          .join("\n"),
    );
  }
  if (a.financials) {
    const f = a.financials;
    parts.push(
      `FINANCIALS (${f.crop}, ${f.areaAcres} acre — ALL figures are TOTALS for the whole ${f.areaAcres}-acre plot, NOT per acre): total cost ৳${f.totalCostBdt}, yield ${f.expectedYieldMaund} maund, revenue ৳${f.grossRevenueBdt}, NET PROFIT ৳${f.netProfitBdt}, ROI ${f.roiPct}%, break-even ${f.breakEvenYieldMaund} maund (৳${f.breakEvenPriceBdtPerMaund}/maund). Within budget: ${f.withinBudget}.${f.range ? ` Sensitivity range: conservative ৳${f.range.conservative.netProfitBdt} (ROI ${f.range.conservative.roiPct}%, ${f.range.conservative.label}) → optimistic ৳${f.range.optimistic.netProfitBdt} (ROI ${f.range.optimistic.roiPct}%). Present profit as this RANGE, base case in the middle.` : ""} Cost lines (totals): ${f.costLines.map((l: any) => `${l.item} ৳${l.totalBdt}`).join(", ")}.`,
    );
  }
  if (a.seasonPlan) {
    const s = a.seasonPlan;
    parts.push(
      `SEASON CALENDAR (${s.crop}): sow ${s.startDate} → harvest ${s.harvestDate} (${s.durationDays} days). Key stages: ${s.stages
        .filter((st: any) => ["sowing", "fertilizer", "harvest"].includes(st.category))
        .map((st: any) => `${st.startDate} ${st.title}${st.weatherNote ? " [" + st.weatherNote + "]" : ""}`)
        .join("; ")}.`,
    );
  }
  if (a.fertilizer) {
    parts.push(
      `FERTILIZER (total ৳${a.fertilizer.totalFertilizerCostBdt}): ` +
        a.fertilizer.doses.map((d: any) => `${d.product} ${d.totalKg}kg on ${d.targetDate}${d.weatherAdjustment ? " [" + d.weatherAdjustment + "]" : ""}`).join("; ") +
        ".",
    );
  }
  if (a.pests) {
    parts.push(
      "PEST/DISEASE RISK: " +
        a.pests.slice(0, 4).map((p: any) => `${p.name} (${p.riskLevel}) — prevent: ${p.prevention[0]}; treat: ${p.treatment[0]} (~৳${p.estimatedTreatmentCostBdtPerAcre}/acre)`).join("; ") +
        ".",
    );
  }
  if (a.scenario) parts.push(`SCENARIO: ${a.scenario.narrative}`);
  if (a.market) parts.push(`MARKET (${a.market.crop}): now ৳${a.market.currentPriceBdtPerMaund}/maund, 30d trend ${a.market.trendPct30d}%, recommendation ${a.market.recommendation}. ${a.market.reasoning}`);
  if (a.suppliers) parts.push(`SUPPLIERS: ${a.suppliers.reasoning}`);
  if (a.checkout) parts.push(`PAYMENT: ${a.checkout.success ? "charged successfully, receipt issued" : "not completed"}.`);
  return parts.join("\n\n");
}

/** Tool responses must be a JSON object for both providers. */
function wrap(result: unknown): Record<string, unknown> {
  if (result && typeof result === "object" && !Array.isArray(result)) return result as Record<string, unknown>;
  return { result };
}

function trace(ctx: AgentContext, partial: Partial<TraceStep> & { type: TraceStep["type"]; label: string }): TraceStep {
  // Prefix ids with the run id so trace rows stay unique across multiple runs
  // (fixes duplicate React keys when the UI accumulates trace across messages).
  const step: TraceStep = { id: `${ctx.runId}:t${ctx.traceIndex}`, index: ctx.traceIndex++, startedAt: Date.now(), ...partial };
  ctx.trace.push(step);
  ctx.emit({ type: "trace", step });
  return step;
}

async function persist(ctx: AgentContext, userMsg: string, answer: string): Promise<void> {
  const msgs: ChatMessage[] = [
    { role: "user", content: userMsg },
    { role: "assistant", content: answer },
  ];
  // Persistence is BEST-EFFORT: on a read-only host (e.g. a serverless deploy)
  // the disk write fails, but the answer has already been streamed to the farmer
  // — losing cross-session memory must never turn into a failed request. Swallow
  // and trace the error instead of letting it bubble to the run's error handler.
  try {
    // Save all computed artifacts ONCE, awaited, behind the store mutex — so the
    // dashboard survives a page refresh (fixes the lost-artifact race).
    if (Object.keys(ctx.artifacts).length > 0) {
      await saveArtifacts(ctx.farmId, ctx.artifacts);
    }
    await appendMessages(ctx.farmId, msgs);
  } catch (e: any) {
    trace(ctx, { type: "info", label: `Memory not persisted this turn (read-only storage?): ${e?.message || e}` });
  }
}
