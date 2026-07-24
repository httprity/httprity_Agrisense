import type { CropRecord, ScenarioResult, FarmProfile } from "@/lib/types";
import { computeFinancials, FinancialOptions } from "./financials";

// ─────────────────────────────────────────────────────────────────────────────
// Scenario simulation (Tier 1).
// Translates a farmer's "what if" into concrete factor changes, re-runs the SAME
// deterministic financial engine, and reports the delta — real changed numbers.
// ─────────────────────────────────────────────────────────────────────────────

export interface ScenarioSpec {
  /** e.g. -30 => rainfall drops 30%. Positive => more rain. */
  rainfallChangePct?: number;
  /** e.g. -40 => budget cut 40% (scales inputs down, which also costs yield). */
  budgetChangePct?: number;
  /** e.g. +15 => farmgate price rises 15%. */
  priceChangePct?: number;
  /** Direct yield shock e.g. -20 => 20% yield loss (pest outbreak, flood). */
  yieldChangePct?: number;
}

const WATER_SENSITIVITY = { low: 0.2, medium: 0.35, high: 0.5 };

export function simulateScenario(
  crop: CropRecord,
  areaAcres: number,
  spec: ScenarioSpec,
  profile?: FarmProfile,
): ScenarioResult {
  const base = computeFinancials(crop, areaAcres, { budgetBdt: profile?.budgetBDT });

  const opts: FinancialOptions = { budgetBdt: profile?.budgetBDT };
  const changed: Record<string, string> = {};
  const narrativeBits: string[] = [];

  let yieldFactor = 1;

  // Rainfall shock → yield via crop water sensitivity.
  if (spec.rainfallChangePct != null && spec.rainfallChangePct !== 0) {
    const sens = WATER_SENSITIVITY[crop.waterNeed];
    const frac = spec.rainfallChangePct / 100;
    const impact = frac * sens; // negative rainfall → negative yield
    yieldFactor *= 1 + impact;
    changed["Rainfall"] = `${spec.rainfallChangePct > 0 ? "+" : ""}${spec.rainfallChangePct}%`;
    narrativeBits.push(
      `${crop.name} has ${crop.waterNeed} water sensitivity, so a ${spec.rainfallChangePct}% rainfall change moves yield by ${(impact * 100).toFixed(1)}%.`,
    );
  }

  // Budget cut → scale inputs, and cutting inputs below baseline costs yield.
  if (spec.budgetChangePct != null && spec.budgetChangePct !== 0) {
    const costFactor = 1 + spec.budgetChangePct / 100;
    opts.costFactor = Math.max(0.1, costFactor);
    if (costFactor < 1) {
      // diminishing inputs: half of the input cut passes through to yield loss
      const yieldHit = (1 - costFactor) * 0.5;
      yieldFactor *= 1 - yieldHit;
      narrativeBits.push(
        `Cutting inputs to ${Math.round(costFactor * 100)}% of baseline reduces yield by ~${(yieldHit * 100).toFixed(0)}% (under-fertilising/less protection).`,
      );
    }
    changed["Budget / inputs"] = `${spec.budgetChangePct > 0 ? "+" : ""}${spec.budgetChangePct}%`;
  }

  // Direct yield shock (pest/flood/heat).
  if (spec.yieldChangePct != null && spec.yieldChangePct !== 0) {
    yieldFactor *= 1 + spec.yieldChangePct / 100;
    changed["Yield shock"] = `${spec.yieldChangePct > 0 ? "+" : ""}${spec.yieldChangePct}%`;
    narrativeBits.push(`A direct ${spec.yieldChangePct}% yield shock is applied.`);
  }

  // Price change.
  if (spec.priceChangePct != null && spec.priceChangePct !== 0) {
    opts.priceFactor = 1 + spec.priceChangePct / 100;
    changed["Farmgate price"] = `${spec.priceChangePct > 0 ? "+" : ""}${spec.priceChangePct}%`;
    narrativeBits.push(`Farmgate price moves ${spec.priceChangePct}%.`);
  }

  opts.yieldFactor = Math.max(0.05, yieldFactor);
  const financials = computeFinancials(crop, areaAcres, opts);

  const deltaNetProfitBdt = Math.round(financials.netProfitBdt - base.netProfitBdt);
  const deltaRoiPct = Math.round((financials.roiPct - base.roiPct) * 10) / 10;

  const dir = deltaNetProfitBdt >= 0 ? "rises" : "falls";
  const narrative =
    `Sensitivity estimate (not a yield forecast): net profit ${dir} from ৳${base.netProfitBdt.toLocaleString()} to ` +
    `৳${financials.netProfitBdt.toLocaleString()} (${deltaNetProfitBdt >= 0 ? "+" : ""}৳${deltaNetProfitBdt.toLocaleString()}, ` +
    `ROI ${deltaRoiPct >= 0 ? "+" : ""}${deltaRoiPct} pts). ` +
    narrativeBits.join(" ");

  return {
    label: Object.entries(changed).map(([k, v]) => `${k} ${v}`).join(", ") || "No change",
    changed,
    financials,
    deltaNetProfitBdt,
    deltaRoiPct,
    narrative,
  };
}
