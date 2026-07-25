import type {
  CropRecord,
  CropRecommendation,
  FarmProfile,
  WeatherReport,
  RiskLevel,
} from "@/lib/types";
import { CROPS } from "@/data/crops";
import { computeFinancials } from "./financials";
import { seasonClimate, seasonSowingDate, withinForecastHorizon } from "./season";

// Climate used for suitability: the live forecast when planting is imminent,
// otherwise labelled seasonal norms for the target season.
interface EffectiveClimate {
  avgTMaxC: number;
  avgTMinC: number;
  weeklyRainMm: number;
  dryStreakDays: number;
  heavyRainDaysCount: number;
  source: "forecast" | "seasonal norms";
}

function buildClimate(profile: FarmProfile, weather?: WeatherReport): EffectiveClimate | undefined {
  const season = profile.targetSeason;
  const sowSoon = season ? withinForecastHorizon(seasonSowingDate(season)) : true;
  if (weather && sowSoon) {
    return {
      avgTMaxC: weather.summary.avgTMaxC,
      avgTMinC: weather.summary.avgTMinC,
      weeklyRainMm: weather.summary.totalRainMm7d,
      dryStreakDays: weather.summary.dryStreakDays,
      heavyRainDaysCount: weather.summary.heavyRainDays.length,
      source: "forecast",
    };
  }
  if (season) {
    const c = seasonClimate(season);
    return {
      avgTMaxC: c.avgTMaxC,
      avgTMinC: c.avgTMinC,
      weeklyRainMm: c.weeklyRainMm,
      dryStreakDays: c.weeklyRainMm < 10 ? 6 : 0,
      heavyRainDaysCount: c.weeklyRainMm >= 40 ? 2 : 0,
      source: "seasonal norms",
    };
  }
  return undefined;
}

// ─────────────────────────────────────────────────────────────────────────────
// Crop recommender — deterministic scoring across soil, season, water and the
// LIVE weather report. Produces ranked candidates each with an explicit reason
// list so the agent can explain *why* (Explainability, Tier 0 #6).
// ─────────────────────────────────────────────────────────────────────────────

export interface RecommendOptions {
  weather?: WeatherReport;
  limit?: number;
}

export function recommendCrops(
  profile: FarmProfile,
  opts: RecommendOptions = {},
): CropRecommendation[] {
  const { weather, limit = 4 } = opts;

  // Season is a hard agronomic constraint, so in-season crops rank first. But a
  // ranking must always offer at least 3 candidates — if a season has fewer
  // (e.g. Kharif-2 is dominated by Aman rice), we top up with the next-best
  // crops from other seasons, which score 0 on the season axis and carry an
  // explicit "not a typical <season> crop" warning.
  let candidates = CROPS;
  if (profile.targetSeason) {
    const inSeason = CROPS.filter((c) => c.seasons.includes(profile.targetSeason!));
    candidates =
      inSeason.length >= 3
        ? inSeason
        : [...inSeason, ...CROPS.filter((c) => !c.seasons.includes(profile.targetSeason!))];
  }

  const climate = buildClimate(profile, weather);
  const scored = candidates.map((crop) => scoreCrop(crop, profile, climate));
  // Deterministic ordering: score desc → profit desc → name asc (no ties).
  scored.sort(
    (a, b) =>
      b.suitabilityScore - a.suitabilityScore ||
      b.roughProfitBdtPerAcre - a.roughProfitBdtPerAcre ||
      a.crop.name.localeCompare(b.crop.name),
  );
  return scored.slice(0, Math.max(3, limit));
}

function scoreCrop(
  crop: CropRecord,
  profile: FarmProfile,
  climate?: EffectiveClimate,
): CropRecommendation {
  const reasons: string[] = [];
  const warnings: string[] = [];

  // Non-saturating weighted score. Component weights sum to exactly 100:
  //   season 25 + soil 20 + water 15 + climate 15 + budget 10 + profit 10 + risk 5
  // Each component is clamped to its own weight, so 100/100 requires being
  // genuinely perfect on every axis — realistic profiles produce a spread.

  // ── Season (25) ──
  let seasonPts = 12; // neutral when the season is unknown
  if (profile.targetSeason) {
    seasonPts = crop.seasons.includes(profile.targetSeason) ? 25 : 0;
    if (seasonPts === 25) {
      reasons.push(`Fits the ${profile.targetSeason} season you're planting for.`);
    } else {
      warnings.push(
        `${crop.name} is NOT a typical ${profile.targetSeason} crop (its seasons: ${crop.seasons.join(
          "; ",
        )}) — shown only as an alternative because few crops suit this season.`,
      );
    }
  }

  // ── Soil (20) ──
  let soilPts = 10; // neutral when unknown
  if (profile.soilType) {
    if (crop.soilFit.includes(profile.soilType)) {
      soilPts = 20;
      reasons.push(`${crop.name} grows well on ${profile.soilType} soil.`);
    } else {
      soilPts = 0;
      warnings.push(
        `${crop.name} is not ideal for ${profile.soilType} soil (prefers ${crop.soilFit.join(", ")}).`,
      );
    }
  }

  // ── Water (15) — rainfall supplements irrigation ──
  let waterPts = 8; // neutral when unknown
  const WATER_RANK: Record<string, number> = { rainfed: 0, limited: 1, moderate: 2, abundant: 3 };
  // An unrecognised value scores neutral rather than NaN. Without this, one
  // off-enum string makes every crop's score NaN, which collapses the sort
  // comparator and silently returns an unranked list.
  if (profile.waterAvailability && WATER_RANK[profile.waterAvailability] != null) {
    const baseRank = WATER_RANK[profile.waterAvailability];
    // Seasonal/forecast rainfall raises the effective supply — a rainfed farm in
    // the monsoon is NOT the same as a rainfed farm in the dry winter.
    const rainBonus = climate && climate.weeklyRainMm >= 25 ? 1 : 0;
    const effRank = baseRank + rainBonus;
    const need = { low: 1, medium: 2, high: 3 }[crop.waterNeed];
    const rainNote = rainBonus ? ` (helped by ${climate!.weeklyRainMm} mm/week ${climate!.source} rainfall)` : "";
    if (effRank >= need) {
      waterPts = 15;
      reasons.push(
        `Your ${profile.waterAvailability} water supply${rainNote} covers ${crop.name}'s ${crop.waterNeed} water need (~${crop.waterNeedMm} mm/season).`,
      );
    } else {
      waterPts = Math.max(0, 15 - 8 * (need - effRank));
      warnings.push(
        `${crop.name} needs ${crop.waterNeed} water (~${crop.waterNeedMm} mm) but your supply is ${profile.waterAvailability}${rainNote} — expect irrigation stress.`,
      );
    }
  }

  // ── Climate (15) — forecast when planting is imminent, else season norms ──
  let climatePts = 8; // neutral when no climate context
  let weatherRisk: RiskLevel = "low";
  if (climate) {
    const src = climate.source;
    const [tLo, tHi] = crop.optimalTempC;
    const avgT = (climate.avgTMaxC + climate.avgTMinC) / 2;
    if (avgT >= tLo && avgT <= tHi) {
      // Score by how central the temperature sits in the optimal band (10–15 pts).
      const center = (tLo + tHi) / 2;
      const half = (tHi - tLo) / 2;
      const centrality = 1 - Math.min(1, Math.abs(avgT - center) / half); // 1 = dead centre
      climatePts = Math.round(10 + 5 * centrality);
      reasons.push(
        `Planting-season mean temperature ~${avgT.toFixed(1)}°C (${src}) sits inside ${crop.name}'s optimal ${tLo}–${tHi}°C band.`,
      );
    } else {
      const distance = avgT < tLo ? tLo - avgT : avgT - tHi;
      climatePts = distance <= 2 ? 6 : 2;
      weatherRisk = "medium";
      warnings.push(
        `Planting-season mean temperature ~${avgT.toFixed(1)}°C (${src}) is outside the optimal ${tLo}–${tHi}°C band for ${crop.name}.`,
      );
    }

    if (crop.waterNeed === "low" && climate.weeklyRainMm > 60) {
      climatePts = Math.max(0, climatePts - 5);
      weatherRisk = "medium";
      warnings.push(
        `~${climate.weeklyRainMm} mm/week rain (${src}) is heavy for a low-water crop like ${crop.name} (waterlogging / disease risk).`,
      );
    }
    if (crop.waterNeed === "high" && climate.dryStreakDays >= 5) {
      climatePts = Math.max(0, climatePts - 4);
      warnings.push(`A dry spell (${src}) means ${crop.name} will lean heavily on irrigation early.`);
    }
    if (climate.heavyRainDaysCount >= 2 && crop.commonDiseases.length > 0) {
      weatherRisk = weatherRisk === "medium" ? "high" : "medium";
    }
  }

  // ── Budget (10) ──
  const perAcreCost = Object.values(crop.costs).reduce((a, b) => a + b, 0);
  let budgetPts = 5; // neutral when unknown
  if (profile.budgetBDT != null && profile.farmSizeAcres != null) {
    const totalCost = perAcreCost * profile.farmSizeAcres;
    if (totalCost > profile.budgetBDT) {
      budgetPts = 0;
      warnings.push(
        `Estimated input cost ৳${totalCost.toLocaleString()} exceeds your ৳${profile.budgetBDT.toLocaleString()} budget for ${profile.farmSizeAcres} acre(s).`,
      );
    } else {
      // Reward headroom: using ≤70% of budget scores full points.
      const usage = totalCost / profile.budgetBDT;
      budgetPts = usage <= 0.7 ? 10 : Math.round(10 - (usage - 0.7) * 20); // 0.7→10, 1.0→4
      reasons.push(
        `Estimated input cost ৳${totalCost.toLocaleString()} fits inside your ৳${profile.budgetBDT.toLocaleString()} budget.`,
      );
    }
  }

  // ── Profit (10) — proportional to baseline ROI, capped ──
  const fin = computeFinancials(crop, 1, { budgetBdt: profile.budgetBDT });
  const roughProfitBdtPerAcre = fin.netProfitBdt;
  const profitPts = Math.max(0, Math.min(10, Math.round(fin.roiPct / 25))); // ROI 250% → 10, 100% → 4
  if (roughProfitBdtPerAcre > 0) {
    reasons.push(
      `Rough margin ≈ ৳${roughProfitBdtPerAcre.toLocaleString()}/acre (ROI ${fin.roiPct}%) at reference farmgate prices.`,
    );
  } else {
    warnings.push(`Thin/negative rough margin at reference prices — treat profit cautiously.`);
  }

  // ── Risk synthesis (5) ──
  const pestPressure = crop.commonPests.length + crop.commonDiseases.length;
  let riskLevel: RiskLevel = weatherRisk;
  if (pestPressure >= 6 && riskLevel !== "high") riskLevel = "medium";
  if (!fin.withinBudget) riskLevel = riskLevel === "low" ? "medium" : riskLevel;
  const riskPts = riskLevel === "low" ? 5 : riskLevel === "medium" ? 3 : 0;

  const score = Math.max(
    0,
    Math.min(100, Math.round(seasonPts + soilPts + waterPts + climatePts + budgetPts + profitPts + riskPts)),
  );
  const suitabilityLabel =
    score >= 80 ? "Excellent" : score >= 65 ? "Good" : score >= 50 ? "Fair" : "Marginal";

  return {
    crop,
    suitabilityScore: score,
    suitabilityLabel,
    riskLevel,
    reasons,
    warnings,
    roughProfitBdtPerAcre,
    citations: [], // real retrieved citations are attached by the recommend_crops tool
  };
}
