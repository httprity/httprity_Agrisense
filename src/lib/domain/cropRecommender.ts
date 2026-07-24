import type {
  CropRecord,
  CropRecommendation,
  FarmProfile,
  WeatherReport,
  RiskLevel,
} from "@/lib/types";
import { CROPS } from "@/data/crops";
import { computeFinancials } from "./financials";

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

  // Only consider crops that fit the target season (a hard agronomic constraint).
  const candidates = profile.targetSeason
    ? CROPS.filter((c) => c.seasons.includes(profile.targetSeason!))
    : CROPS;

  const scored = candidates.map((crop) => scoreCrop(crop, profile, weather));
  scored.sort((a, b) => b.suitabilityScore - a.suitabilityScore);
  return scored.slice(0, Math.max(3, limit));
}

function scoreCrop(
  crop: CropRecord,
  profile: FarmProfile,
  weather?: WeatherReport,
): CropRecommendation {
  const reasons: string[] = [];
  const warnings: string[] = [];
  let score = 50;

  // ── Season ──
  if (profile.targetSeason && crop.seasons.includes(profile.targetSeason)) {
    score += 18;
    reasons.push(`Fits the ${profile.targetSeason} season you're planting for.`);
  }

  // ── Soil ──
  if (profile.soilType) {
    if (crop.soilFit.includes(profile.soilType)) {
      score += 15;
      reasons.push(`${crop.name} grows well on ${profile.soilType} soil.`);
    } else {
      score -= 12;
      warnings.push(
        `${crop.name} is not ideal for ${profile.soilType} soil (prefers ${crop.soilFit.join(
          ", ",
        )}).`,
      );
    }
  }

  // ── Water availability vs crop demand ──
  if (profile.waterAvailability) {
    const rank = { rainfed: 0, limited: 1, moderate: 2, abundant: 3 }[profile.waterAvailability];
    const need = { low: 1, medium: 2, high: 3 }[crop.waterNeed];
    if (rank >= need) {
      score += 12;
      reasons.push(
        `Your ${profile.waterAvailability} water supply covers ${crop.name}'s ${crop.waterNeed} water need (~${crop.waterNeedMm} mm/season).`,
      );
    } else {
      score -= 10 * (need - rank);
      warnings.push(
        `${crop.name} needs ${crop.waterNeed} water (~${crop.waterNeedMm} mm) but your supply is ${profile.waterAvailability} — expect irrigation stress.`,
      );
    }
  }

  // ── Weather grounding (uses the REAL forecast) ──
  let weatherRisk: RiskLevel = "low";
  if (weather) {
    const [tLo, tHi] = crop.optimalTempC;
    const avgT = (weather.summary.avgTMaxC + weather.summary.avgTMinC) / 2;
    if (avgT >= tLo && avgT <= tHi) {
      score += 8;
      reasons.push(
        `Forecast mean temperature ~${avgT.toFixed(1)}°C sits inside ${crop.name}'s optimal ${tLo}–${tHi}°C band.`,
      );
    } else {
      score -= 6;
      weatherRisk = "medium";
      warnings.push(
        `Forecast mean temperature ~${avgT.toFixed(1)}°C is outside the optimal ${tLo}–${tHi}°C band for ${crop.name}.`,
      );
    }

    const rain7 = weather.summary.totalRainMm7d;
    if (crop.waterNeed === "low" && rain7 > 60) {
      score -= 6;
      weatherRisk = "medium";
      warnings.push(
        `${rain7} mm of rain forecast in 7 days is heavy for a low-water crop like ${crop.name} (waterlogging / disease risk).`,
      );
    }
    if (crop.waterNeed === "high" && weather.summary.dryStreakDays >= 5) {
      score -= 5;
      warnings.push(
        `A ${weather.summary.dryStreakDays}-day dry streak is forecast; ${crop.name} will lean heavily on irrigation early.`,
      );
    }
    if (weather.summary.heavyRainDays.length >= 2 && crop.commonDiseases.length > 0) {
      weatherRisk = weatherRisk === "medium" ? "high" : "medium";
    }
  }

  // ── Budget check (per-acre baseline vs farmer budget for the whole plot) ──
  const perAcreCost = Object.values(crop.costs).reduce((a, b) => a + b, 0);
  if (profile.budgetBDT != null && profile.farmSizeAcres != null) {
    const totalCost = perAcreCost * profile.farmSizeAcres;
    if (totalCost > profile.budgetBDT) {
      score -= 8;
      warnings.push(
        `Estimated input cost ৳${totalCost.toLocaleString()} exceeds your ৳${profile.budgetBDT.toLocaleString()} budget for ${profile.farmSizeAcres} acre(s).`,
      );
    } else {
      reasons.push(
        `Estimated input cost ৳${totalCost.toLocaleString()} fits inside your ৳${profile.budgetBDT.toLocaleString()} budget.`,
      );
    }
  }

  // ── Rough profit (per-acre, at baseline) ──
  const fin = computeFinancials(crop, 1, { budgetBdt: profile.budgetBDT });
  const roughProfitBdtPerAcre = fin.netProfitBdt;
  if (roughProfitBdtPerAcre > 0) {
    reasons.push(
      `Rough margin ≈ ৳${roughProfitBdtPerAcre.toLocaleString()}/acre (ROI ${fin.roiPct}%) at current farmgate prices.`,
    );
  } else {
    warnings.push(`Thin/negative rough margin at current prices — treat profit cautiously.`);
    score -= 5;
  }

  // ── Risk synthesis ──
  const pestPressure = crop.commonPests.length + crop.commonDiseases.length;
  let riskLevel: RiskLevel = weatherRisk;
  if (pestPressure >= 6 && riskLevel !== "high") riskLevel = "medium";
  if (!fin.withinBudget) riskLevel = riskLevel === "low" ? "medium" : riskLevel;

  score = Math.max(0, Math.min(100, Math.round(score)));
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
    citations: [`kb:crop-suitability`, `kb:${crop.id}`, `kb:fertilizer-guide`],
  };
}
