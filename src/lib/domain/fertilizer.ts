import type {
  CropRecord,
  FertilizerPlan,
  FertilizerDose,
  IrrigationEvent,
  WeatherReport,
  SoilType,
} from "@/lib/types";
import { FERT_SPLITS, phenologyType } from "./phenology";

// ── Soil-specific guidance (BARC FRG-2024 / DAE extension practice) ──────────
// The FRG nutrient TOTALS are fixed by crop + soil-test category; soil TEXTURE
// changes how that nitrogen is best delivered and managed. Light (sandy) soils
// leach N, so top-dresses are split smaller and more frequent; heavy (clay)
// soils fix phosphorus and waterlog. These notes are guidance, not invented
// doses — the cited kg totals are unchanged.
const SOIL_FERT_NOTE: Record<SoilType, string> = {
  sandy:
    "Sandy soil holds little water or nutrients and leaches nitrogen fast — each urea top-dress below is split into two smaller passes about a week apart, and urea should never go on just before heavy rain. Work in compost or well-rotted cow dung to build holding capacity.",
  "sandy-loam":
    "Sandy-loam drains quickly and loses nitrogen to leaching — urea top-dresses below are split into smaller, more frequent passes; adding organic matter improves retention.",
  loamy:
    "Loam holds water and nutrients well — the standard split schedule applies with no soil-specific change needed.",
  silt:
    "Silt can crust hard after irrigation — break the surface crust so seedlings emerge and top-dressed fertilizer reaches the roots.",
  "silt-loam":
    "Silt-loam holds moisture well but can crust — keep the surface open after irrigation so top-dressed nitrogen moves into the root zone.",
  "clay-loam":
    "Clay-loam retains nutrients well but can fix phosphorus and waterlog — place TSP near the root zone and keep the field draining so roots don't suffocate.",
  clay:
    "Clay holds nutrients strongly but fixes phosphorus and waterlogs easily — band TSP near the roots and ensure the field drains before top-dressing nitrogen.",
};

const isLightSoil = (soil?: SoilType) => soil === "sandy" || soil === "sandy-loam";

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
  soilType?: SoilType,
): FertilizerPlan {
  const area = Math.max(0.01, areaAcres);
  const f = crop.fertilizer;
  let doses: FertilizerDose[] = [];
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

  // On light (sandy) soils, split each substantial urea top-dress into two
  // smaller passes ~1 week apart to cut leaching loss. The total nitrogen is
  // UNCHANGED (the FRG-cited amount) — only its delivery is adapted to the soil.
  if (isLightSoil(soilType)) {
    doses = splitUreaForLightSoil(doses, area, weather);
  }

  const irrigation = buildIrrigation(crop, startDate, weather);
  const totalFertilizerCostBdt = round0(doses.reduce((sum, d) => sum + d.costBdt, 0));

  return {
    crop: crop.name,
    doses,
    irrigation,
    totalFertilizerCostBdt,
    soilNote: soilType ? SOIL_FERT_NOTE[soilType] : undefined,
  };
}

/**
 * Replace each urea dose ≥ 15 kg/acre with two half-doses a week apart. Totals
 * are preserved (the second half is the remainder, so rounding never leaks kg),
 * so the plan's total cost and total nitrogen are identical to the base plan.
 */
function splitUreaForLightSoil(
  doses: FertilizerDose[],
  area: number,
  weather?: WeatherReport,
): FertilizerDose[] {
  const out: FertilizerDose[] = [];
  for (const d of doses) {
    if (d.product !== "Urea" || d.kgPerAcre < 15) {
      out.push(d);
      continue;
    }
    const firstKgAc = round1(d.kgPerAcre / 2);
    const secondKgAc = round1(d.kgPerAcre - firstKgAc);
    const firstTot = round1(firstKgAc * area);
    const secondTot = round1(secondKgAc * area);
    const secondDate = addDays(new Date(d.targetDate + "T00:00:00Z"), 7);
    out.push({
      ...d,
      kgPerAcre: firstKgAc,
      totalKg: firstTot,
      costBdt: round0(firstTot * PRICE.urea),
      reasoning: d.reasoning + " Split 1 of 2 — sandy soil leaches nitrogen, so this pass is halved.",
    });
    out.push({
      ...d,
      stage: d.stage + " (2nd pass)",
      daysAfterSowing: d.daysAfterSowing + 7,
      targetDate: iso(secondDate),
      kgPerAcre: secondKgAc,
      totalKg: secondTot,
      costBdt: round0(secondTot * PRICE.urea),
      reasoning: "Split 2 of 2 — apply ~1 week after the first pass to keep nitrogen available on light soil.",
      weatherAdjustment: nitrogenWeatherNote(secondDate, weather),
    });
  }
  return out;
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
