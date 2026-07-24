import type { AgentContext } from "./types";
import type { TraceStep, FarmProfile } from "@/lib/types";
import { executeTool, missingFields } from "./tools";

// ─────────────────────────────────────────────────────────────────────────────
// Deterministic agronomy engine — the resilient fallback used when no LLM key is
// present or the LLM call fails. It parses obvious details from the message,
// runs the SAME real tools (weather, RAG, recommender, planner, financials,
// fertilizer, pests), and writes a grounded, explained answer. This guarantees
// the demo never dead-ends and every number still comes from a real tool call.
// ─────────────────────────────────────────────────────────────────────────────

const DISTRICTS = [
  "Dhaka", "Bogura", "Bogra", "Rangpur", "Rajshahi", "Khulna", "Sylhet", "Barisal", "Comilla",
  "Cumilla", "Mymensingh", "Jessore", "Jashore", "Dinajpur", "Faridpur", "Tangail", "Pabna",
  "Kushtia", "Noakhali", "Feni", "Gazipur", "Narsingdi", "Jamalpur", "Naogaon", "Natore",
  "Chattogram", "Chittagong", "Cox's Bazar", "Gopalganj", "Madaripur", "Sirajganj",
];

export async function runDeterministic(message: string, ctx: AgentContext): Promise<string> {
  const patch = parseProfile(message);
  if (Object.keys(patch).length > 0) {
    await step(ctx, "update_farm_profile", patch);
  }

  const missing = missingFields(ctx.profile);
  if (missing.length > 0) {
    return askForMissing(ctx.profile, missing);
  }

  // Profile complete → run the full grounded pipeline.
  await step(ctx, "get_weather", {});
  const kbQuery = `${ctx.profile.targetSeason} ${ctx.profile.soilType} soil crop selection fertilizer`;
  await step(ctx, "search_knowledge_base", { query: kbQuery });
  const recs = (await step(ctx, "recommend_crops", {})) as any[];

  const scenario = parseScenario(message);
  const topId = ctx.recommendations?.[0]?.crop.id;
  if (!topId) return "I couldn't rank crops for this profile. Please check the farm details.";

  await step(ctx, "create_season_plan", { cropId: topId });
  await step(ctx, "compute_financials", { cropId: topId });
  await step(ctx, "fertilizer_schedule", { cropId: topId });
  await step(ctx, "assess_pest_risk", { cropId: topId });

  let scenarioBlock = "";
  if (scenario) {
    const sc = (await step(ctx, "simulate_scenario", { cropId: topId, ...scenario })) as any;
    scenarioBlock = `\n\n**Scenario:** ${sc.narrative}`;
  }

  return composeAnswer(ctx) + scenarioBlock;
}

// ── Run a tool with trace steps (mirrors the LLM path's tracing) ─────────────
async function step(ctx: AgentContext, tool: string, args: Record<string, unknown>): Promise<unknown> {
  const s0 = Date.now();
  const call: TraceStep = {
    id: `t${ctx.traceIndex}`,
    index: ctx.traceIndex++,
    type: "tool_call",
    tool,
    label: `Calling ${tool}`,
    params: args,
    startedAt: s0,
  };
  ctx.trace.push(call);
  ctx.emit({ type: "trace", step: call });

  let result: unknown;
  let ok = true;
  try {
    result = await executeTool(tool, args, ctx);
    if (result && typeof result === "object" && "error" in (result as any)) ok = false;
  } catch (e: any) {
    result = { error: e?.message || String(e) };
    ok = false;
  }
  call.durationMs = Date.now() - s0;
  call.ok = ok;

  const resStep: TraceStep = {
    id: `t${ctx.traceIndex}`,
    index: ctx.traceIndex++,
    type: "tool_result",
    tool,
    label: `${tool} returned`,
    result,
    ok,
    startedAt: Date.now(),
    durationMs: Date.now() - s0,
  };
  ctx.trace.push(resStep);
  ctx.emit({ type: "trace", step: resStep });
  return result;
}

// ── Lightweight message parsing (best-effort; the LLM path is richer) ────────
function parseProfile(message: string): Partial<FarmProfile> {
  const m = message.toLowerCase();
  const patch: Partial<FarmProfile> = {};

  // farm size
  const acre = m.match(/(\d+(?:\.\d+)?)\s*acre/);
  const bigha = m.match(/(\d+(?:\.\d+)?)\s*bigha/);
  if (acre) patch.farmSizeAcres = parseFloat(acre[1]);
  else if (bigha) patch.farmSizeAcres = Math.round(parseFloat(bigha[1]) * 0.33 * 100) / 100;

  // budget
  const budget =
    m.match(/(?:৳|tk|taka|bdt)\s*([\d,]+)/) || m.match(/([\d,]{3,})\s*(?:taka|tk|bdt|৳)/);
  if (budget) patch.budgetBDT = parseInt(budget[1].replace(/,/g, ""), 10);

  // soil
  if (/\bsandy[-\s]?loam/.test(m)) patch.soilType = "sandy-loam";
  else if (/\bclay[-\s]?loam/.test(m)) patch.soilType = "clay-loam";
  else if (/\bsilt[-\s]?loam/.test(m)) patch.soilType = "silt-loam";
  else if (/\bsandy/.test(m)) patch.soilType = "sandy";
  else if (/\bclay/.test(m)) patch.soilType = "clay";
  else if (/\bloam/.test(m)) patch.soilType = "loamy";
  else if (/\bsilt/.test(m)) patch.soilType = "silt";

  // water
  if (/rain[-\s]?fed|rainfed|no irrigation/.test(m)) patch.waterAvailability = "rainfed";
  else if (/limited water|scarce water|little water/.test(m)) patch.waterAvailability = "limited";
  else if (/abundant|plenty of water|canal|river|deep tube ?well/.test(m)) patch.waterAvailability = "abundant";
  else if (/moderate|tube ?well|shallow|irrigation/.test(m)) patch.waterAvailability = "moderate";

  // season
  if (/\baus\b|pre[-\s]?monsoon/.test(m)) patch.targetSeason = "Kharif-1 (Aus / pre-monsoon)";
  else if (/\baman\b|monsoon/.test(m)) patch.targetSeason = "Kharif-2 (Aman / monsoon)";
  else if (/\brabi\b|\bboro\b|winter|dry season/.test(m)) patch.targetSeason = "Rabi (winter / dry)";

  // location — district match, else "in <Place>"
  const dist = DISTRICTS.find((d) => m.includes(d.toLowerCase()));
  if (dist) patch.location = { name: dist, latitude: NaN, longitude: NaN };
  else {
    const loc = message.match(/\b(?:in|at|near|from)\s+([A-Z][a-zA-Z'\s]{2,25})/);
    if (loc) patch.location = { name: loc[1].trim(), latitude: NaN, longitude: NaN };
  }
  // pass location as string so update_farm_profile geocodes it
  if (patch.location) (patch as any).location = patch.location.name;

  return patch;
}

function parseScenario(message: string): Record<string, number> | null {
  const m = message.toLowerCase();
  const out: Record<string, number> = {};
  const rain = m.match(/rain(?:fall)?\s*(?:drops?|falls?|down|reduce[sd]?|cut)\s*(?:by\s*)?(\d+)\s*%/);
  if (rain) out.rainfallChangePct = -parseInt(rain[1], 10);
  const rainUp = m.match(/rain(?:fall)?\s*(?:rises?|up|increase[sd]?)\s*(?:by\s*)?(\d+)\s*%/);
  if (rainUp) out.rainfallChangePct = parseInt(rainUp[1], 10);
  const budget = m.match(/budget\s*(?:cut|drops?|reduce[sd]?|down)\s*(?:by\s*)?(\d+)\s*%/);
  if (budget) out.budgetChangePct = -parseInt(budget[1], 10);
  const price = m.match(/price\s*(?:rises?|up|increase[sd]?)\s*(?:by\s*)?(\d+)\s*%/);
  if (price) out.priceChangePct = parseInt(price[1], 10);
  const priceDown = m.match(/price\s*(?:drops?|falls?|down)\s*(?:by\s*)?(\d+)\s*%/);
  if (priceDown) out.priceChangePct = -parseInt(priceDown[1], 10);
  return Object.keys(out).length ? out : null;
}

function askForMissing(profile: FarmProfile, missing: string[]): string {
  const labels: Record<string, string> = {
    location: "your farm's **location** (district/town)",
    farmSizeAcres: "your **farm size** (in acres or bigha)",
    soilType: "your **soil type** (sandy, loamy, clay, silt-loam…)",
    waterAvailability: "your **water availability** (rainfed, limited, moderate, abundant)",
    budgetBDT: "your **budget** for the season (in ৳)",
    targetSeason: "your **target season** (Rabi/winter, Kharif-1/Aus, or Kharif-2/Aman)",
  };
  const known = summarizeKnown(profile);
  return `Thanks! To build your costed, weather-aware season plan I still need ${missing.length} thing${
    missing.length > 1 ? "s" : ""
  }:

${missing.map((f) => "- " + (labels[f] || f)).join("\n")}
${known ? `\n_So far I have: ${known}._` : ""}

You can give them all in one message, e.g. _"2 acres of loamy soil in Bogura, moderate irrigation, ৳40,000 budget, Rabi season."_`;
}

function summarizeKnown(p: FarmProfile): string {
  const bits: string[] = [];
  if (p.location) bits.push(p.location.name);
  if (p.farmSizeAcres != null) bits.push(`${p.farmSizeAcres} acre`);
  if (p.soilType) bits.push(p.soilType);
  if (p.waterAvailability) bits.push(p.waterAvailability + " water");
  if (p.budgetBDT != null) bits.push(`৳${p.budgetBDT.toLocaleString()}`);
  if (p.targetSeason) bits.push(p.targetSeason);
  return bits.join(", ");
}

// ── Compose a grounded markdown answer from the accumulated artifacts ────────
function composeAnswer(ctx: AgentContext): string {
  const p = ctx.profile;
  const w = ctx.weather;
  const recs = ctx.recommendations ?? [];
  const top = recs[0];
  const fin = ctx.financials;
  const plan = ctx.seasonPlan;
  const fert = ctx.fertilizer;
  const pests = ctx.pests ?? [];

  const lines: string[] = [];
  lines.push(`## Season plan for ${p.location?.name ?? "your farm"} — ${p.targetSeason}`);

  if (w) {
    lines.push(
      `\n**Live weather (${w.source.split("—")[0].trim()}):** next 7 days ~${w.summary.totalRainMm7d} mm rain, ${w.summary.avgTMinC}–${w.summary.avgTMaxC}°C.` +
        (w.summary.heavyRainDays.length ? ` Heavy rain expected on ${w.summary.heavyRainDays.join(", ")}.` : " No heavy-rain days flagged."),
    );
  }

  if (top) {
    lines.push(`\n### Recommended crop: **${top.crop.name}** (${top.suitabilityScore}/100, ${top.suitabilityLabel})`);
    lines.push(top.reasons.map((r) => "- " + r).join("\n"));
    if (top.warnings.length) lines.push(`\n_Watch-outs:_ ${top.warnings.join(" ")}`);
    lines.push(
      `\n**Other options:** ` +
        recs.slice(1, 4).map((r) => `${r.crop.name} (${r.suitabilityScore})`).join(", "),
    );
  }

  if (fin) {
    lines.push(
      `\n### Financials (${fin.areaAcres} acre, ${fin.crop})\n` +
        `- Total cost: **৳${fin.totalCostBdt.toLocaleString()}**\n` +
        `- Expected yield: **${fin.expectedYieldMaund} maund** → revenue **৳${fin.grossRevenueBdt.toLocaleString()}**\n` +
        `- **Net profit ৳${fin.netProfitBdt.toLocaleString()} · ROI ${fin.roiPct}% · break-even ${fin.breakEvenYieldMaund} maund (৳${fin.breakEvenPriceBdtPerMaund}/maund)**` +
        (fin.budgetBdt != null ? `\n- Budget check: ${fin.withinBudget ? "✅ within" : "⚠️ exceeds"} your ৳${fin.budgetBdt.toLocaleString()} budget` : ""),
    );
  }

  if (plan) {
    const key = plan.stages.filter((s) => ["sowing", "fertilizer", "harvest"].includes(s.category)).slice(0, 4);
    lines.push(
      `\n### Calendar (sowing ${plan.startDate} → harvest ${plan.harvestDate})\n` +
        key.map((s) => `- **${s.startDate}** — ${s.title}${s.weatherNote ? ` · ${s.weatherNote}` : ""}`).join("\n"),
    );
  }

  if (fert && fert.doses.length) {
    const first = fert.doses[0];
    const nitro = fert.doses.find((d) => d.product === "Urea");
    lines.push(
      `\n### Inputs\n- Fertilizer cost ≈ **৳${fert.totalFertilizerCostBdt.toLocaleString()}**. Basal: ${first.product} ${first.totalKg} kg on ${first.targetDate}.` +
        (nitro ? `\n- First urea top-dress: **${nitro.totalKg} kg on ${nitro.targetDate}**.${nitro.weatherAdjustment ? " ⚠ " + nitro.weatherAdjustment : ""}` : ""),
    );
  }

  if (pests.length) {
    const high = pests.filter((r) => r.riskLevel !== "low").slice(0, 3);
    if (high.length) {
      lines.push(
        `\n### Pest & disease watch\n` +
          high.map((r) => `- **${r.name}** (${r.riskLevel}): ${r.triggeredBy[0]} Prevention: ${r.prevention[0]}.`).join("\n"),
      );
    }
  }

  lines.push(`\n---\n_Every number above came from a real tool call — open the **Agent Trace** panel to verify._`);
  return lines.join("\n");
}
