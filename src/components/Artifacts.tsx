"use client";
import React from "react";
import type {
  WeatherReport,
  CropRecommendation,
  SeasonPlan,
  FinancialProjection,
  FertilizerPlan,
  PestRisk,
  ScenarioResult,
  MarketIntel,
  SupplierMatch,
} from "@/lib/types";
import { showsAnalytics, type Lang, type PresentationMode } from "@/lib/presentation/modes";
import FarmerSummary from "./FarmerSummary";

export const taka = (n: number) => "৳" + Math.round(n).toLocaleString("en-IN");

function riskColor(r: string) {
  return r === "high"
    ? "text-red-300 bg-red-500/15 border-red-500/30"
    : r === "medium"
      ? "text-amber-300 bg-amber-500/15 border-amber-500/30"
      : "text-brand-300 bg-brand-500/15 border-brand-500/30";
}

function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2">
      <div className="label">{label}</div>
      <div className="text-lg font-bold text-white">{value}</div>
      {hint && <div className="text-[11px] text-slate-400">{hint}</div>}
    </div>
  );
}

function SectionTitle({ icon, children }: { icon: string; children: React.ReactNode }) {
  return (
    <h3 className="mb-2 flex items-center gap-2 text-sm font-bold text-brand-200">
      <span className="text-base">{icon}</span>
      {children}
    </h3>
  );
}

// Real, attributable citations shown beside a recommendation.
function Citations({ items }: { items?: any[] }) {
  if (!items || items.length === 0) return null;
  return (
    <div className="mt-2 border-t border-white/10 pt-1.5">
      <div className="label mb-1">📚 Grounded in (retrieved sources)</div>
      <div className="flex flex-wrap gap-1">
        {items.map((c, i) => {
          const label = `${c.title} · ${(c.publisher || c.source || "").split("—")[0].trim()}${c.year ? " " + c.year : ""}`;
          return c.url ? (
            <a key={i} href={c.url} target="_blank" rel="noreferrer" title={c.snippet}
              className="chip !text-[10px] hover:bg-white/10 hover:text-brand-200">
              {label} ↗
            </a>
          ) : (
            <span key={i} className="chip !text-[10px]" title={c.snippet}>{label}</span>
          );
        })}
      </div>
    </div>
  );
}

// ── Weather ──────────────────────────────────────────────────────────────────
function WeatherCard({ w }: { w: WeatherReport }) {
  return (
    <div className="card animate-fade-in">
      <SectionTitle icon="🌦️">
        Live Weather — {w.location.name}
        {w.location.admin1 ? `, ${w.location.admin1}` : ""}
      </SectionTitle>
      <div className="mb-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Now" value={`${w.current.temperatureC}°C`} hint={`${w.current.humidityPct}% RH`} />
        <Stat label="7-day rain" value={`${w.summary.totalRainMm7d} mm`} />
        <Stat label="Temp range" value={`${w.summary.avgTMinC}–${w.summary.avgTMaxC}°C`} />
        <Stat label="Dry streak" value={`${w.summary.dryStreakDays} d`} />
      </div>
      <div className="flex gap-1 overflow-x-auto pb-1">
        {w.daily.slice(0, 10).map((d) => (
          <div key={d.date} className="min-w-[64px] rounded-lg border border-white/10 bg-white/5 p-2 text-center">
            <div className="text-[10px] text-slate-400">{d.date.slice(5)}</div>
            <div className="text-sm font-bold">{d.tMaxC}°</div>
            <div className="text-[10px] text-slate-400">{d.tMinC}°</div>
            <div className={`mt-1 text-[11px] font-semibold ${d.rainMm >= 20 ? "text-sky-300" : "text-slate-300"}`}>
              💧{d.rainMm}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-2 text-[11px] text-slate-500">Source: {w.source}</div>
    </div>
  );
}

// ── Crop recommendations ─────────────────────────────────────────────────────
function CropCards({ recs, selectedId }: { recs: CropRecommendation[]; selectedId?: string }) {
  // The star follows the ONE authoritative selected crop (falls back to rank #1),
  // so the dashboard, plan and final answer always agree.
  const starId = selectedId && recs.some((r) => r.crop.id === selectedId) ? selectedId : recs[0]?.crop.id;
  return (
    <div className="card animate-fade-in">
      <SectionTitle icon="🌾">Crop Recommendations</SectionTitle>
      <div className="grid gap-2 md:grid-cols-2">
        {recs.map((r) => (
          <div key={r.crop.id} className={`rounded-xl border p-3 ${r.crop.id === starId ? "border-brand-500/40 bg-brand-500/10" : "border-white/10 bg-white/5"}`}>
            <div className="flex items-center justify-between">
              <div className="font-bold text-white">
                {r.crop.id === starId && <span className="mr-1">⭐</span>}
                {r.crop.name} <span className="text-xs text-slate-400">{r.crop.localName}</span>
              </div>
              <span className={`chip ${riskColor(r.riskLevel)}`}>{r.riskLevel} risk</span>
            </div>
            <div className="mt-1 flex items-center gap-2">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
                <div className="h-full rounded-full bg-brand-400" style={{ width: `${r.suitabilityScore}%` }} />
              </div>
              <span className="text-xs font-semibold text-brand-200">{r.suitabilityScore}/100</span>
            </div>
            <div className="mt-1 text-xs text-slate-300">
              💧 {r.crop.waterNeed} water · 📈 ~{taka(r.roughProfitBdtPerAcre)}/acre · {r.suitabilityLabel}
            </div>
            <ul className="mt-1.5 space-y-0.5 text-[12px] text-slate-300">
              {r.reasons.slice(0, 2).map((reason, j) => (
                <li key={j}>• {reason}</li>
              ))}
            </ul>
            {r.warnings.length > 0 && (
              <div className="mt-1 text-[11px] text-amber-300">⚠ {r.warnings[0]}</div>
            )}
          </div>
        ))}
      </div>
      <Citations items={recs[0]?.citations} />
    </div>
  );
}

// ── Season plan timeline ─────────────────────────────────────────────────────
const CAT_ICON: Record<string, string> = {
  "land-prep": "🚜",
  sowing: "🌱",
  fertilizer: "🧪",
  irrigation: "💧",
  weeding: "🌿",
  "pest-check": "🐛",
  harvest: "🌾",
};

function SeasonPlanCard({ plan }: { plan: SeasonPlan }) {
  return (
    <div className="card animate-fade-in">
      <SectionTitle icon="📅">
        Season Calendar — {plan.crop} · {plan.startDate} → {plan.harvestDate} ({plan.durationDays} days)
        {(plan as any).sowingWindow && (
          <span className="chip !text-[10px]" title="Normal sowing window for this crop">
            window: {(plan as any).sowingWindow}
          </span>
        )}
      </SectionTitle>
      <ol className="relative space-y-2 border-l border-white/10 pl-4">
        {plan.stages.map((s) => (
          <li key={s.key} className="relative">
            <span className="absolute -left-[22px] flex h-4 w-4 items-center justify-center rounded-full bg-ink-700 text-[10px]">
              {CAT_ICON[s.category] || "•"}
            </span>
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="text-xs font-bold text-brand-200">{s.startDate}</span>
              <span className="text-sm font-semibold text-white">{s.title}</span>
              <span className="text-[11px] text-slate-500">day {s.offsetDays}</span>
            </div>
            <div className="text-[12px] text-slate-400">{s.actions[0]}</div>
            {s.weatherNote && <div className="mt-0.5 text-[11px] text-amber-300">{s.weatherNote}</div>}
          </li>
        ))}
      </ol>
    </div>
  );
}

// ── Financials ───────────────────────────────────────────────────────────────
function FinancialCard({ fin }: { fin: FinancialProjection }) {
  const profitable = fin.netProfitBdt >= 0;
  return (
    <div className="card animate-fade-in">
      <SectionTitle icon="💰">
        Financial Projection — {fin.crop} ({fin.areaAcres} acre)
      </SectionTitle>
      <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Total cost" value={taka(fin.totalCostBdt)} />
        <Stat label="Revenue" value={taka(fin.grossRevenueBdt)} hint={`${fin.expectedYieldMaund} maund`} />
        <Stat
          label="Net profit"
          value={<span className={profitable ? "text-brand-300" : "text-red-300"}>{taka(fin.netProfitBdt)}</span>}
          hint={`ROI ${fin.roiPct}%`}
        />
        <Stat label="Break-even" value={`${fin.breakEvenYieldMaund} md`} hint={`${taka(fin.breakEvenPriceBdtPerMaund)}/md`} />
      </div>
      <div className="overflow-hidden rounded-xl border border-white/10">
        <table className="w-full text-sm">
          <thead className="bg-white/5 text-left text-[11px] uppercase text-slate-400">
            <tr>
              <th className="px-3 py-1.5">Cost item</th>
              <th className="px-3 py-1.5 text-right">৳/acre</th>
              <th className="px-3 py-1.5 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {fin.costLines.map((l) => (
              <tr key={l.item} className="border-t border-white/5">
                <td className="px-3 py-1.5 text-slate-200">{l.item}</td>
                <td className="px-3 py-1.5 text-right text-slate-400">{taka(l.bdtPerAcre)}</td>
                <td className="px-3 py-1.5 text-right font-medium">{taka(l.totalBdt)}</td>
              </tr>
            ))}
            <tr className="border-t border-white/10 bg-white/5 font-bold">
              <td className="px-3 py-1.5">Total</td>
              <td className="px-3 py-1.5" />
              <td className="px-3 py-1.5 text-right">{taka(fin.totalCostBdt)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      {fin.range && (
        <div className="mt-2 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2 py-1.5">
            <div className="label">Conservative</div>
            <div className="text-sm font-bold text-amber-200">{taka(fin.range.conservative.netProfitBdt)}</div>
            <div className="text-[10px] text-slate-400">ROI {fin.range.conservative.roiPct}% · {fin.range.conservative.label}</div>
          </div>
          <div className="rounded-lg border border-white/15 bg-white/10 px-2 py-1.5">
            <div className="label">Base</div>
            <div className="text-sm font-bold text-white">{taka(fin.netProfitBdt)}</div>
            <div className="text-[10px] text-slate-400">ROI {fin.roiPct}%</div>
          </div>
          <div className="rounded-lg border border-brand-500/30 bg-brand-500/10 px-2 py-1.5">
            <div className="label">Optimistic</div>
            <div className="text-sm font-bold text-brand-200">{taka(fin.range.optimistic.netProfitBdt)}</div>
            <div className="text-[10px] text-slate-400">ROI {fin.range.optimistic.roiPct}% · {fin.range.optimistic.label}</div>
          </div>
        </div>
      )}
      {fin.budgetBdt != null && (
        <div className={`mt-2 text-xs ${fin.withinBudget ? "text-brand-300" : "text-amber-300"}`}>
          {fin.withinBudget ? "✅ Within" : "⚠️ Exceeds"} the {taka(fin.budgetBdt)} budget.
        </div>
      )}
      <div className="mt-1 text-[11px] text-slate-500">{fin.assumptions.join(" ")}</div>
    </div>
  );
}

// ── Fertilizer schedule ──────────────────────────────────────────────────────
function FertilizerCard({ plan }: { plan: FertilizerPlan }) {
  return (
    <div className="card animate-fade-in">
      <SectionTitle icon="🧪">
        Fertilizer & Irrigation — {plan.crop} · total {taka(plan.totalFertilizerCostBdt)}
      </SectionTitle>
      {plan.soilNote && (
        <div className="mb-2 rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-1.5 text-[12px] text-amber-100/90">
          <span className="font-semibold text-amber-200">Soil-matched: </span>
          {plan.soilNote}
        </div>
      )}
      <div className="space-y-1.5">
        {plan.doses.map((d, i) => (
          <div key={i} className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5">
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold text-white">
                {d.product} {d.kgPerAcre} kg/acre <span className="text-slate-400">({d.totalKg} kg)</span>
              </span>
              <span className="text-xs text-brand-200">{d.targetDate} · day {d.daysAfterSowing}</span>
            </div>
            <div className="text-[11px] text-slate-400">{d.stage} · {taka(d.costBdt)} · organic: {d.organicAlternative}</div>
            {d.weatherAdjustment && <div className="text-[11px] text-amber-300">⚠ {d.weatherAdjustment}</div>}
          </div>
        ))}
      </div>
      {plan.irrigation.length > 0 && (
        <div className="mt-2">
          <div className="label mb-1">Irrigation</div>
          <div className="flex flex-wrap gap-1.5">
            {plan.irrigation.map((ev, i) => (
              <span key={i} className={`chip ${ev.skipIfRain ? "border-sky-400/30 text-sky-300" : ""}`}>
                {ev.stage}: {ev.depthMm}mm · {ev.targetDate}
              </span>
            ))}
          </div>
        </div>
      )}
      <Citations items={(plan as any).citations} />
    </div>
  );
}

// ── Pest & disease ───────────────────────────────────────────────────────────
function PestCard({ pests }: { pests: PestRisk[] }) {
  return (
    <div className="card animate-fade-in">
      <SectionTitle icon="🐛">Pest & Disease Risk</SectionTitle>
      <div className="grid gap-2 md:grid-cols-2">
        {pests.slice(0, 6).map((p, i) => (
          <div key={i} className="rounded-lg border border-white/10 bg-white/5 p-2.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-white">
                {p.type === "disease" ? "🦠" : "🐛"} {p.name}
              </span>
              <span className={`chip ${riskColor(p.riskLevel)}`}>{p.riskLevel}</span>
            </div>
            <div className="text-[11px] text-slate-400">{p.window} · treat ≈ {taka(p.estimatedTreatmentCostBdtPerAcre)}/acre</div>
            <div className="mt-1 text-[12px] text-slate-300">🛡️ {p.prevention[0]}</div>
            <div className="text-[12px] text-slate-300">💊 {p.treatment[0]}</div>
          </div>
        ))}
      </div>
      <Citations items={pests[0]?.citations} />
    </div>
  );
}

// ── Scenario ─────────────────────────────────────────────────────────────────
function ScenarioCard({ sc }: { sc: ScenarioResult }) {
  const up = sc.deltaNetProfitBdt >= 0;
  return (
    <div className="card animate-fade-in">
      <SectionTitle icon="🔮">Scenario — {sc.label}</SectionTitle>
      <div className="mb-2 grid grid-cols-3 gap-2">
        <Stat label="New profit" value={taka(sc.financials.netProfitBdt)} />
        <Stat label="Δ profit" value={<span className={up ? "text-brand-300" : "text-red-300"}>{up ? "+" : ""}{taka(sc.deltaNetProfitBdt)}</span>} />
        <Stat label="New ROI" value={`${sc.financials.roiPct}%`} hint={`${up ? "+" : ""}${sc.deltaRoiPct} pts`} />
      </div>
      <p className="text-[13px] text-slate-300">{sc.narrative}</p>
    </div>
  );
}

// ── Market intel ─────────────────────────────────────────────────────────────
function MarketCard({ mk }: { mk: MarketIntel }) {
  const recColor =
    mk.recommendation === "sell-now" ? "text-amber-300" : mk.recommendation === "wait" ? "text-brand-300" : "text-sky-300";
  const max = Math.max(...mk.history.map((h) => h.priceBdtPerMaund));
  return (
    <div className="card animate-fade-in">
      <SectionTitle icon="📊">Market — {mk.crop}</SectionTitle>
      <div className="mb-2 flex items-end gap-1">
        {mk.history.map((h, i) => (
          <div key={i} className="flex flex-1 flex-col items-center">
            <div className="w-full rounded-t bg-brand-500/50" style={{ height: `${(h.priceBdtPerMaund / max) * 60 + 8}px` }} />
            <div className="mt-0.5 text-[9px] text-slate-500">{h.date.slice(5)}</div>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between text-sm">
        <span>Now <b>{taka(mk.currentPriceBdtPerMaund)}</b>/md</span>
        <span className="text-slate-400">30d {mk.trendPct30d >= 0 ? "+" : ""}{mk.trendPct30d}%</span>
        <span className={`font-bold uppercase ${recColor}`}>{mk.recommendation}</span>
      </div>
      <p className="mt-1 text-[12px] text-slate-400">{mk.reasoning}</p>
    </div>
  );
}

// ── Suppliers ────────────────────────────────────────────────────────────────
function SupplierCard({ sm }: { sm: SupplierMatch }) {
  return (
    <div className="card animate-fade-in">
      <SectionTitle icon="🏪">Suppliers — {sm.quantity} {sm.unit} {sm.need}</SectionTitle>
      <div className="space-y-1">
        {sm.options.slice(0, 4).map((s, i) => (
          <div key={s.id} className={`flex items-center justify-between rounded-lg border px-3 py-1.5 text-sm ${i === 0 ? "border-brand-500/40 bg-brand-500/10" : "border-white/10 bg-white/5"}`}>
            <div>
              {i === 0 && "⭐ "}
              <span className="font-semibold">{s.name}</span>
              <span className="ml-2 text-[11px] text-slate-400">{s.deliveryDays}d · {s.distanceKm}km · ★{s.rating}{s.inStock ? "" : " · out of stock"}</span>
            </div>
            <div className="font-bold text-brand-200">{taka(s.pricePerUnitBdt)}/{s.unit}</div>
          </div>
        ))}
      </div>
      <p className="mt-1 text-[12px] text-slate-400">{sm.reasoning}</p>
    </div>
  );
}

// ── Retrieval (RAG) evidence ─────────────────────────────────────────────────
function RetrievalCard({ r }: { r: any }) {
  return (
    <div className="card animate-fade-in">
      <SectionTitle icon="📚">Knowledge Retrieved · <span className="text-[11px] font-normal text-slate-400">{r.mode} RAG</span></SectionTitle>
      <div className="space-y-1.5">
        {(r.passages || []).map((p: any, i: number) => (
          <div key={i} className="rounded-lg border border-white/10 bg-white/5 p-2">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold text-brand-200">{p.title}</span>
              <span className="text-[10px] text-slate-500">score {p.score}</span>
            </div>
            <div className="text-[12px] text-slate-300">{p.text}</div>
            <div className="mt-0.5 text-[10px] text-slate-500">
              — {p.publisher || p.source}{p.year ? `, ${p.year}` : ""}
              {p.url && (
                <>
                  {" · "}
                  <a href={p.url} target="_blank" rel="noreferrer" className="text-brand-300 underline">source ↗</a>
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Dashboard composer ───────────────────────────────────────────────────────
// The cards themselves are mode-independent — `mode` only decides which of them
// a farmer sees. No card recomputes anything; they all render stored artifacts.
export default function Dashboard({
  artifacts,
  mode = "detailed",
  lang = "en",
}: {
  artifacts: Record<string, any>;
  mode?: PresentationMode;
  lang?: Lang;
}) {
  const has = (k: string) => artifacts[k] != null;
  const empty = Object.keys(artifacts).length === 0;
  const analytics = showsAnalytics(mode);

  if (empty) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center text-slate-400">
        <div className="text-5xl">🌱</div>
        <div className="max-w-sm text-sm">
          {mode === "farmer"
            ? "Tell me about your farm and your plan will appear here — what to grow, what it costs, when to harvest and what to do first."
            : "Your farm dashboard will fill in here as the agent works — live weather, ranked crops, a dated calendar, costed finances, fertilizer schedule, pest risk and more."}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Farmer mode leads with the seven-point summary and hides the dense
          analytic cards; the farmer still gets weather and the calendar. */}
      {mode === "farmer" && <FarmerSummary artifacts={artifacts} lang={lang} />}
      {has("weather") && <WeatherCard w={artifacts.weather} />}
      {analytics && has("recommendations") && (
        <CropCards recs={artifacts.recommendations} selectedId={artifacts.selectedCropId} />
      )}
      {analytics && has("financials") && <FinancialCard fin={artifacts.financials} />}
      {has("seasonPlan") && <SeasonPlanCard plan={artifacts.seasonPlan} />}
      {analytics && has("fertilizer") && <FertilizerCard plan={artifacts.fertilizer} />}
      {analytics && has("pests") && <PestCard pests={artifacts.pests} />}
      {/* Scenario / market / supplier cards answer something the farmer asked
          for directly, so they stay visible in every mode. */}
      {has("scenario") && <ScenarioCard sc={artifacts.scenario} />}
      {has("market") && <MarketCard mk={artifacts.market} />}
      {has("suppliers") && <SupplierCard sm={artifacts.suppliers} />}
      {analytics && has("retrieval") && <RetrievalCard r={artifacts.retrieval} />}
    </div>
  );
}
