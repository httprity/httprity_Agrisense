import type { CropRecord, FinancialProjection, CostLine } from "@/lib/types";

// ─────────────────────────────────────────────────────────────────────────────
// Financial engine — pure, deterministic, and inspectable.
// Every number below is derived from the inputs; change an input and the
// outputs change correctly (verified in tests/financials.test.mjs).
// ─────────────────────────────────────────────────────────────────────────────

export interface FinancialOptions {
  /** Multiply the baseline expected yield (e.g. 0.7 => 30% yield loss). */
  yieldFactor?: number;
  /** Multiply the farmgate price (e.g. 1.2 => 20% higher price). */
  priceFactor?: number;
  /** Multiply ALL input costs (e.g. 0.6 => 40% budget cut). */
  costFactor?: number;
  /** Override the expected yield in maund/acre outright. */
  yieldMaundPerAcreOverride?: number;
  /** Override the farmgate price in BDT/maund outright. */
  priceBdtPerMaundOverride?: number;
  /** Farmer's total budget for this crop, used to flag over-budget plans. */
  budgetBdt?: number;
}

export function computeFinancials(
  crop: CropRecord,
  areaAcres: number,
  opts: FinancialOptions = {},
): FinancialProjection {
  const area = Math.max(0.01, areaAcres);
  const costFactor = opts.costFactor ?? 1;
  const yieldFactor = opts.yieldFactor ?? 1;
  const priceFactor = opts.priceFactor ?? 1;

  const c = crop.costs;
  const baseLines: { item: string; perAcre: number; note?: string }[] = [
    { item: "Seed / planting material", perAcre: c.seedBdtPerAcre },
    { item: "Fertilizer", perAcre: c.fertilizerBdtPerAcre },
    { item: "Labour", perAcre: c.laborBdtPerAcre },
    { item: "Irrigation", perAcre: c.irrigationBdtPerAcre },
    { item: "Pesticide / crop protection", perAcre: c.pesticideBdtPerAcre },
    { item: "Land preparation", perAcre: c.landPrepBdtPerAcre },
    { item: "Miscellaneous", perAcre: c.miscBdtPerAcre },
  ];

  const costLines: CostLine[] = baseLines.map((l) => {
    const perAcre = round0(l.perAcre * costFactor);
    return { item: l.item, bdtPerAcre: perAcre, totalBdt: round0(perAcre * area), note: l.note };
  });

  const totalCostBdt = round0(costLines.reduce((s, l) => s + l.totalBdt, 0));

  const yieldPerAcre =
    opts.yieldMaundPerAcreOverride ?? crop.expectedYieldMaundPerAcre * yieldFactor;
  const expectedYieldMaund = round1(yieldPerAcre * area);

  const price =
    opts.priceBdtPerMaundOverride ?? round0(crop.farmgatePriceBdtPerMaund * priceFactor);

  const grossRevenueBdt = round0(expectedYieldMaund * price);
  const netProfitBdt = round0(grossRevenueBdt - totalCostBdt);
  const roiPct = totalCostBdt > 0 ? round1((netProfitBdt / totalCostBdt) * 100) : 0;

  // Break-even: the yield (at current price) or price (at current yield) where profit = 0.
  const breakEvenYieldMaund = price > 0 ? round1(totalCostBdt / price) : 0;
  const breakEvenPriceBdtPerMaund =
    expectedYieldMaund > 0 ? round0(totalCostBdt / expectedYieldMaund) : 0;

  const profitPerAcreBdt = round0(netProfitBdt / area);
  const withinBudget = opts.budgetBdt == null ? true : totalCostBdt <= opts.budgetBdt;

  return {
    crop: crop.name,
    areaAcres: round2(area),
    costLines,
    totalCostBdt,
    expectedYieldMaund,
    farmgatePriceBdtPerMaund: price,
    grossRevenueBdt,
    netProfitBdt,
    roiPct,
    breakEvenYieldMaund,
    breakEvenPriceBdtPerMaund,
    profitPerAcreBdt,
    withinBudget,
    budgetBdt: opts.budgetBdt,
    assumptions: [
      `Yield assumed at ${round1(yieldPerAcre)} maund/acre (1 maund = 37.32 kg).`,
      `Farmgate price assumed at ৳${price.toLocaleString()}/maund.`,
      `Costs are per-acre baselines from Bangladesh extension references, scaled to ${round2(
        area,
      )} acre${area === 1 ? "" : "s"}.`,
      costFactor !== 1
        ? `Input costs scaled by ${Math.round(costFactor * 100)}% for this scenario.`
        : "Input costs at baseline (100%).",
    ],
  };
}

function round0(n: number): number {
  return Math.round(n);
}
function round1(n: number): number {
  return Math.round((n + Number.EPSILON) * 10) / 10;
}
function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}
