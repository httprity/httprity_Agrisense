import { recommendCrops } from "../src/lib/domain/cropRecommender";
import { computeFinancials } from "../src/lib/domain/financials";
import type { FarmProfile } from "../src/lib/types";

const base: FarmProfile = {
  id: "t", createdAt: "", updatedAt: "",
  location: { name: "Rangpur", latitude: 25.74, longitude: 89.27 },
  farmSizeAcres: 2, soilType: "clay-loam", waterAvailability: "rainfed",
  targetSeason: "Kharif-2 (Aman / monsoon)",
};

for (const [label, budget] of [["budget = 65000 (correct)", 65000], ["budget = NaN (after extract bug)", NaN]] as const) {
  console.log(`\n════ ${label} ════`);
  const recs = recommendCrops({ ...base, budgetBDT: budget as number });
  for (const r of recs) {
    const f = computeFinancials(r.crop, 2, { budgetBdt: budget as number });
    console.log(`  ${r.crop.id.padEnd(12)} score=${String(r.suitabilityScore).padStart(4)} label=${r.suitabilityLabel.padEnd(9)} 2ac cost=৳${String(f.totalCostBdt).padStart(7)} profit=৳${String(f.netProfitBdt).padStart(7)}`);
  }
  const top = recs[0];
  const tf = computeFinancials(top.crop, 2, { budgetBdt: budget as number });
  console.log(`  → TOP PICK: ${top.crop.name}  cost ৳${tf.totalCostBdt}  revenue ৳${tf.grossRevenueBdt}  profit ৳${tf.netProfitBdt}`);
}
