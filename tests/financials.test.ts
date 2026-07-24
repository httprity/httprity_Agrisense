import test from "node:test";
import assert from "node:assert/strict";
import { computeFinancials } from "../src/lib/domain/financials";
import { CROPS } from "../src/data/crops";

// The financial engine is the scored "correct financial math" core. These tests
// assert internal consistency and that outputs respond correctly to input change.

test("cost lines sum to the total cost for every crop", () => {
  for (const crop of CROPS) {
    const f = computeFinancials(crop, 2.5);
    const sum = f.costLines.reduce((s, l) => s + l.totalBdt, 0);
    assert.equal(f.totalCostBdt, Math.round(sum), `total cost mismatch for ${crop.name}`);
  }
});

test("revenue = yield × price, and profit = revenue − cost", () => {
  for (const crop of CROPS) {
    const f = computeFinancials(crop, 3);
    assert.equal(f.grossRevenueBdt, Math.round(f.expectedYieldMaund * f.farmgatePriceBdtPerMaund));
    assert.equal(f.netProfitBdt, f.grossRevenueBdt - f.totalCostBdt);
  }
});

test("ROI equals profit / cost × 100", () => {
  for (const crop of CROPS) {
    const f = computeFinancials(crop, 1);
    const expected = Math.round((f.netProfitBdt / f.totalCostBdt) * 1000) / 10;
    assert.equal(f.roiPct, expected, `ROI mismatch for ${crop.name}`);
  }
});

test("break-even is where profit is zero (yield × price ≈ cost)", () => {
  for (const crop of CROPS) {
    const f = computeFinancials(crop, 2);
    // break-even yield at current price should recover total cost within rounding
    const recovered = f.breakEvenYieldMaund * f.farmgatePriceBdtPerMaund;
    assert.ok(Math.abs(recovered - f.totalCostBdt) <= f.farmgatePriceBdtPerMaund + 1);
    // break-even price at current yield should recover total cost within rounding
    const recovered2 = f.breakEvenPriceBdtPerMaund * f.expectedYieldMaund;
    assert.ok(Math.abs(recovered2 - f.totalCostBdt) <= f.expectedYieldMaund + 1);
  }
});

test("doubling area doubles cost and revenue (linearity)", () => {
  const crop = CROPS[0];
  const a = computeFinancials(crop, 1);
  const b = computeFinancials(crop, 2);
  assert.ok(Math.abs(b.totalCostBdt - 2 * a.totalCostBdt) <= 10);
  assert.ok(Math.abs(b.grossRevenueBdt - 2 * a.grossRevenueBdt) <= 10);
});

test("input factors change outputs in the right direction", () => {
  const crop = CROPS.find((c) => c.id === "boro-rice")!;
  const base = computeFinancials(crop, 1);
  const cheaper = computeFinancials(crop, 1, { costFactor: 0.5 });
  assert.ok(cheaper.totalCostBdt < base.totalCostBdt, "cost factor 0.5 should reduce cost");
  const pricier = computeFinancials(crop, 1, { priceFactor: 1.2 });
  assert.ok(pricier.grossRevenueBdt > base.grossRevenueBdt, "price factor 1.2 should raise revenue");
  const lower = computeFinancials(crop, 1, { yieldFactor: 0.7 });
  assert.ok(lower.expectedYieldMaund < base.expectedYieldMaund, "yield factor 0.7 should reduce yield");
});

test("budget flag trips when cost exceeds budget", () => {
  const crop = CROPS.find((c) => c.id === "potato")!; // high input cost
  const f = computeFinancials(crop, 5, { budgetBdt: 1000 });
  assert.equal(f.withinBudget, false);
});
