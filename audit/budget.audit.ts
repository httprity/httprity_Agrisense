import { recommendCrops } from "../src/lib/domain/cropRecommender";
import { computeFinancials } from "../src/lib/domain/financials";
import { CROPS } from "../src/data/crops";
import type { FarmProfile } from "../src/lib/types";

const p: FarmProfile = {
  id: "t", createdAt: "", updatedAt: "",
  location: { name: "Rangpur", latitude: 25.74, longitude: 89.27 },
  farmSizeAcres: 2, soilType: "clay-loam", waterAvailability: "rainfed",
  budgetBDT: 65000, targetSeason: "Kharif-2 (Aman / monsoon)",
};
console.log("Profile: 2 acre, clay-loam, rainfed, budget ৳65,000, Aman\n");
const recs = recommendCrops(p);
for (const r of recs) {
  const f = computeFinancials(r.crop, 2, { budgetBdt: 65000 });
  const over = f.totalCostBdt > 65000;
  console.log(
    `${r.crop.id.padEnd(12)} score=${String(r.suitabilityScore).padStart(3)} ` +
    `cost=৳${String(f.totalCostBdt).padStart(7)} profit=৳${String(f.netProfitBdt).padStart(7)} ` +
    `ROI=${String(f.roiPct).padStart(6)}% withinBudget=${f.withinBudget}${over ? `  ⚠ OVER BUDGET by ৳${f.totalCostBdt - 65000}` : ""}`
  );
  const bw = r.warnings.filter((w) => /budget/i.test(w));
  if (bw.length) console.log(`              warning: ${bw[0]}`);
}
console.log("\nTop pick:", recs[0].crop.name, "— is it affordable?", computeFinancials(recs[0].crop, 2, { budgetBdt: 65000 }).withinBudget);

// How often across all seasons does the #1 pick bust the budget?
console.log("\n--- #1 pick affordability sweep (2 acre) ---");
for (const season of ["Rabi (winter / dry)", "Kharif-1 (Aus / pre-monsoon)", "Kharif-2 (Aman / monsoon)"] as const) {
  for (const budget of [20000, 50000, 65000, 150000]) {
    const r = recommendCrops({ ...p, targetSeason: season, budgetBDT: budget })[0];
    const f = computeFinancials(r.crop, 2, { budgetBdt: budget });
    console.log(`${season.slice(0, 12).padEnd(13)} budget=৳${String(budget).padStart(6)} → ${r.crop.id.padEnd(11)} cost=৳${String(f.totalCostBdt).padStart(7)} ${f.withinBudget ? "OK" : "⚠ OVER"}`);
  }
}
