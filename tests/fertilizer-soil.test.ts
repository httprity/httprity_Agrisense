import test from "node:test";
import assert from "node:assert/strict";
import { findCrop } from "../src/data/crops";
import { generateFertilizerPlan } from "../src/lib/domain/fertilizer";
import { nextSowingDate } from "../src/lib/domain/season";

// Fertilizer is now tied to soil: light (sandy) soils split urea into smaller,
// more frequent passes to cut leaching — WITHOUT changing the FRG-cited totals.

const rice = findCrop("aman-rice")!;
const start = nextSowingDate(rice.id, "Kharif-2 (Aman / monsoon)");

function ureaTotal(plan: { doses: { product: string; totalKg: number }[] }) {
  return Math.round(plan.doses.filter((d) => d.product === "Urea").reduce((s, d) => s + d.totalKg, 0) * 10) / 10;
}

test("sandy soil splits urea but preserves total nitrogen and cost", () => {
  const base = generateFertilizerPlan(rice, 2, start); // no soil → baseline
  const sandy = generateFertilizerPlan(rice, 2, start, undefined, "sandy");

  const baseUrea = base.doses.filter((d) => d.product === "Urea").length;
  const sandyUrea = sandy.doses.filter((d) => d.product === "Urea").length;
  assert.ok(sandyUrea > baseUrea, "sandy soil produces MORE urea passes");

  assert.ok(Math.abs(ureaTotal(sandy) - ureaTotal(base)) <= 0.3, "total urea kg unchanged");
  assert.ok(Math.abs(sandy.totalFertilizerCostBdt - base.totalFertilizerCostBdt) <= 3, "total cost unchanged");
  assert.ok(!!sandy.soilNote && /sandy|leach/i.test(sandy.soilNote), "sandy soil note present");
});

test("clay soil carries guidance but does NOT split urea", () => {
  const base = generateFertilizerPlan(rice, 2, start);
  const clay = generateFertilizerPlan(rice, 2, start, undefined, "clay");
  const baseUrea = base.doses.filter((d) => d.product === "Urea").length;
  const clayUrea = clay.doses.filter((d) => d.product === "Urea").length;
  assert.equal(clayUrea, baseUrea, "clay soil keeps the standard urea schedule");
  assert.ok(!!clay.soilNote && /clay|phosphorus|drain/i.test(clay.soilNote), "clay soil note present");
});

test("no soil argument = unchanged baseline (back-compat)", () => {
  const base = generateFertilizerPlan(rice, 2, start);
  assert.equal(base.soilNote, undefined);
  // cost still equals the sum of doses
  const sum = base.doses.reduce((s, d) => s + d.costBdt, 0);
  assert.ok(Math.abs(base.totalFertilizerCostBdt - sum) <= 2);
});

test("split urea doses stay dated within the season", () => {
  const sandy = generateFertilizerPlan(rice, 2, start, undefined, "sandy");
  const harvestApprox = new Date(start.getTime() + rice.durationDays * 86400000).toISOString().slice(0, 10);
  for (const d of sandy.doses) {
    assert.ok(d.targetDate <= harvestApprox, `${d.stage} on ${d.targetDate} is within the season`);
  }
});
