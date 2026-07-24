import test from "node:test";
import assert from "node:assert/strict";
import type { FarmProfile } from "../src/lib/types";
import { recommendCrops } from "../src/lib/domain/cropRecommender";
import { generateSeasonPlan } from "../src/lib/domain/seasonPlanner";
import { computeFinancials } from "../src/lib/domain/financials";
import { generateFertilizerPlan } from "../src/lib/domain/fertilizer";
import { computePestRisks } from "../src/lib/domain/pests";
import { nextSowingDate } from "../src/lib/domain/season";
import { findCrop } from "../src/data/crops";

// Exercises the mandatory pipeline the orchestrator forces (weather omitted so
// the test stays offline). Proves every stage produces coherent output and that
// season + phenology corrections hold end to end.

const rabiProfile: FarmProfile = {
  id: "t",
  location: { name: "Rangpur", latitude: 25.7, longitude: 89.25, country: "Bangladesh" },
  farmSizeAcres: 2,
  soilType: "loamy",
  waterAvailability: "moderate",
  budgetBDT: 70000, // realistic for 2 acres at BCR-calibrated production costs
  targetSeason: "Rabi (winter / dry)",
  createdAt: "",
  updatedAt: "",
};

test("recommender returns >=3 Rabi-appropriate crops, top crop in season", () => {
  const recs = recommendCrops(rabiProfile, {});
  assert.ok(recs.length >= 3);
  // top crop must belong to the Rabi season
  assert.ok(recs[0].crop.seasons.includes("Rabi (winter / dry)"));
  // Rabi has plenty of candidates, so no out-of-season top-up should appear
  assert.ok(recs.every((r) => r.crop.seasons.includes("Rabi (winter / dry)")));
});

test("sparse season still ranks >=3, in-season crop first, alternatives warned", () => {
  // Kharif-2 (Aman) is dominated by Aman rice — Tier 0 still requires >=3 ranked.
  const aman: FarmProfile = {
    ...rabiProfile,
    soilType: "clay-loam",
    waterAvailability: "rainfed",
    targetSeason: "Kharif-2 (Aman / monsoon)",
  };
  const recs = recommendCrops(aman, {});
  assert.ok(recs.length >= 3, "at least three candidates are ranked");
  assert.equal(recs[0].crop.id, "aman-rice", "the in-season crop ranks first");
  // Every out-of-season top-up must carry an explicit warning.
  for (const r of recs.slice(1)) {
    if (!r.crop.seasons.includes("Kharif-2 (Aman / monsoon)")) {
      assert.ok(
        r.warnings.some((w) => /NOT a typical/.test(w)),
        `${r.crop.name} must be flagged as an out-of-season alternative`,
      );
      assert.ok(r.suitabilityScore < recs[0].suitabilityScore, "alternatives rank below the in-season crop");
    }
  }
});

test("full pipeline produces a coherent, complete plan", () => {
  const recs = recommendCrops(rabiProfile, {});
  const crop = recs[0].crop;
  const start = nextSowingDate(crop.id, rabiProfile.targetSeason);

  const plan = generateSeasonPlan(crop, start);
  assert.ok(plan.stages.length >= 5, "plan has multiple stages");
  assert.ok(new Date(plan.harvestDate) > new Date(plan.startDate), "harvest after sowing");
  // Rabi sowing must be in the Oct–Feb window, never mid-year monsoon
  assert.ok([9, 10, 11, 0, 1].includes(new Date(plan.startDate).getUTCMonth()), "Rabi sows in winter window");

  const fin = computeFinancials(crop, rabiProfile.farmSizeAcres!, { budgetBdt: rabiProfile.budgetBDT });
  assert.equal(fin.netProfitBdt, fin.grossRevenueBdt - fin.totalCostBdt);

  const fert = generateFertilizerPlan(crop, rabiProfile.farmSizeAcres!, start);
  assert.ok(fert.doses.length >= 1);
  assert.ok(fert.totalFertilizerCostBdt > 0);

  const pests = computePestRisks(crop);
  assert.ok(pests.length >= 1, "at least one pest/disease flagged");
});

test("scoring is non-saturating: no 100/100 ties at the top (Dinajpur case)", () => {
  const dinajpur: FarmProfile = {
    ...rabiProfile,
    location: { name: "Dinajpur", latitude: 25.62, longitude: 88.63, country: "Bangladesh" },
  };
  const recs = recommendCrops(dinajpur, {});
  // No crop should hit a perfect 100, and the top two must not tie.
  assert.ok(recs.every((r) => r.suitabilityScore < 100), "no saturated 100/100 scores");
  assert.notEqual(recs[0].suitabilityScore, recs[1].suitabilityScore, "top two crops are separated");
  // Deterministic: two runs produce the identical ordering.
  const again = recommendCrops(dinajpur, {});
  assert.deepEqual(
    again.map((r) => r.crop.id),
    recs.map((r) => r.crop.id),
  );
});

test("pulses get a single nitrogen dose, not repeated urea top-dressing", () => {
  const lentil = findCrop("lentil")!;
  const start = nextSowingDate(lentil.id, "Rabi (winter / dry)");
  const fert = generateFertilizerPlan(lentil, 1, start);
  const ureaDoses = fert.doses.filter((d) => d.product === "Urea");
  assert.equal(ureaDoses.length, 1, "N-fixing pulse uses one starter urea dose");
});

test("rice gets rice-specific phenology stages", () => {
  const boro = findCrop("boro-rice")!;
  const plan = generateSeasonPlan(boro, nextSowingDate(boro.id, "Rabi (winter / dry)"));
  const keys = plan.stages.map((s) => s.key);
  assert.ok(keys.includes("transplant") && keys.includes("panicle"), "rice-specific stages present");
});
