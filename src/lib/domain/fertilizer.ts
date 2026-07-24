import type {
  CropRecord,
  FertilizerPlan,
  FertilizerDose,
  IrrigationEvent,
  WeatherReport,
} from "@/lib/types";
import { FERT_SPLITS, phenologyType } from "./phenology";

// ─────────────────────────────────────────────────────────────────────────────
// Fertilizer & irrigation scheduler (Tier 1).
// Splits the crop's nutrient requirement across CROP-SPECIFIC growth stages
// (see phenology.ts — pulses get a single starter dose, not three urea
// top-dressings), prices each dose, suggests an organic alternative, and shifts
// nitrogen timing around forecast heavy rain to cut runoff/leaching loss.
// ─────────────────────────────────────────────────────────────────────────────

// Approximate Bangladesh retail prices (BDT/kg).
const PRICE = { urea: 27, tsp: 27, mop: 20, gypsum: 15 };

const ORGANIC: Record<string, string> = {
  urea: "Well-rotted cow dung / poultry manure or mustard oil-cake for slow-release N",
  tsp: "Bone meal or rock phosphate + compost for phosphorus",
  mop: "Wood ash or banana-pseudostem compost for potassium",
  gypsum: "Compost enriched with elemental sulphur",
};

export function generateFertilizerPlan(
  crop: CropRecord,
  areaAcres: number,
  startDate: Date,
  weather?: WeatherReport,
): FertilizerPlan {
  const area = Math.max(0.01, areaAcres);
  const f = crop.fertilizer;
  const doses: FertilizerDose[] = [];
  const splits = FERT_SPLITS[phenologyType(crop)];

  for (const s of splits) {
    const das = Math.round(s.fraction * crop.durationDays);
    const targetDate = addDays(startDate, das);
    const parts = [
      { product: "Urea", keyName: "urea" as const, kgPerAcre: round1(f.ureaKgPerAcre * s.urea) },
      { product: "TSP", keyName: "tsp" as const, kgPerAcre: round1(f.tspKgPerAcre * s.tsp) },
      { product: "MOP", keyName: "mop" as const, kgPerAcre: round1(f.mopKgPerAcre * s.mop) },
      { product: "Gypsum", keyName: "gypsum" as const, kgPerAcre: round1((f.gypsumKgPerAcre ?? 0) * s.gypsum) },
    ].filter((p) => p.kgPerAcre > 0);

    for (const p of parts) {
      const totalKg = round1(p.kgPerAcre * area);
      const costBdt = round0(totalKg * PRICE[p.keyName]);
      doses.push({
        stage: s.stage,
        daysAfterSowing: das,
        targetDate: iso(targetDate),
        product: p.product,
        kgPerAcre: p.kgPerAcre,
        totalKg,
        organicAlternative: ORGANIC[p.keyName],
        costBdt,
        reasoning: s.reasoning,
        weatherAdjustment:
          p.keyName === "urea" ? nitrogenWeatherNote(targetDate, weather) : undefined,
      });
    }
  }

  const irrigation = buildIrrigation(crop, startDate, weather);
  const totalFertilizerCostBdt = round0(doses.reduce((sum, d) => sum + d.costBdt, 0));

  return { crop: crop.name, doses, irrigation, totalFertilizerCostBdt };
}

function nitrogenWeatherNote(target: Date, weather?: WeatherReport): string | undefined {
  if (!weather) return undefined;
  const near = weather.daily.filter((d) => {
    const dt = new Date(d.date);
    return dt >= addDays(target, -1) && dt <= addDays(target, 2);
  });
  const heavy = near.find((d) => d.rainMm >= 20);
  if (heavy) {
    return `Heavy rain (${heavy.rainMm} mm on ${heavy.date}) near this date — delay urea until 2–3 days after the rain to prevent up to ~30% nitrogen runoff/leaching loss.`;
  }
  return undefined;
}

function buildIrrigation(
  crop: CropRecord,
  startDate: Date,
  weather?: WeatherReport,
): IrrigationEvent[] {
  const all = [
    { stage: "Establishment", fraction: 0.1, depthMm: 50, reasoning: "Critical root-initiation moisture.", need: "medium" },
    { stage: "Active vegetative", fraction: 0.3, depthMm: 50, reasoning: "Sustains tillering/canopy growth.", need: "high" },
    { stage: "Reproductive (peak demand)", fraction: 0.6, depthMm: 60, reasoning: "Flowering/grain-fill is the most drought-sensitive stage.", need: "low" },
    { stage: "Grain/tuber fill", fraction: 0.78, depthMm: 50, reasoning: "Fills the yield, then taper off.", need: "medium" },
  ];
  // Fewer irrigation events for low-water crops; the reproductive event is always
  // kept because it's the most drought-sensitive stage.
  const keep =
    crop.waterNeed === "high"
      ? ["low", "medium", "high"]
      : crop.waterNeed === "medium"
        ? ["low", "medium"]
        : ["low"];
  const stages = all.filter((s) => keep.includes(s.need));
  return stages.map((s) => {
      const das = Math.round(s.fraction * crop.durationDays);
      const targetDate = addDays(startDate, das);
      const rainNear = weather
        ? weather.daily
            .filter((d) => {
              const dt = new Date(d.date);
              return dt >= addDays(targetDate, -1) && dt <= addDays(targetDate, 2);
            })
            .reduce((sum, d) => sum + d.rainMm, 0)
        : 0;
      return {
        stage: s.stage,
        daysAfterSowing: das,
        targetDate: iso(targetDate),
        depthMm: s.depthMm,
        reasoning:
          s.reasoning +
          (rainNear >= 25 ? ` Forecast rain (~${round1(rainNear)} mm) may cover this — verify soil moisture first.` : ""),
        skipIfRain: rainNear >= 25,
      };
    });
}

function addDays(d: Date, days: number): Date {
  // UTC arithmetic (see seasonPlanner) — avoids the Dhaka off-by-one on ISO dates.
  const r = new Date(d);
  r.setUTCDate(r.getUTCDate() + days);
  return r;
}
function iso(d: Date): string {
  return d.toISOString().slice(0, 10);
}
function round0(n: number): number {
  return Math.round(n);
}
function round1(n: number): number {
  return Math.round((n + Number.EPSILON) * 10) / 10;
}
