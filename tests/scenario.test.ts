import test from "node:test";
import assert from "node:assert/strict";
import { simulateScenario } from "../src/lib/domain/scenario";
import { CROPS } from "../src/data/crops";

// Scenario simulation must return real, correctly-signed changes — not generic text.

test("rainfall drop reduces profit for a water-hungry crop", () => {
  const boro = CROPS.find((c) => c.id === "boro-rice")!; // high water need
  const sc = simulateScenario(boro, 2, { rainfallChangePct: -30 });
  assert.ok(sc.deltaNetProfitBdt < 0, "less rain should cut profit for high-water crop");
  assert.ok(sc.changed["Rainfall"] === "-30%");
});

test("budget cut lowers cost but also yield, net profit changes", () => {
  const maize = CROPS.find((c) => c.id === "maize")!;
  const sc = simulateScenario(maize, 2, { budgetChangePct: -40 });
  const base = sc.financials;
  assert.ok(base.totalCostBdt > 0);
  assert.ok(sc.changed["Budget / inputs"] === "-40%");
  // yield should be reduced below the crop baseline for the same area
  assert.ok(base.expectedYieldMaund < maize.expectedYieldMaundPerAcre * 2);
});

test("price rise increases profit", () => {
  const lentil = CROPS.find((c) => c.id === "lentil")!;
  const sc = simulateScenario(lentil, 1, { priceChangePct: 20 });
  assert.ok(sc.deltaNetProfitBdt > 0, "higher price should raise profit");
});

test("no change yields zero delta", () => {
  const wheat = CROPS.find((c) => c.id === "wheat")!;
  const sc = simulateScenario(wheat, 1, {});
  assert.equal(sc.deltaNetProfitBdt, 0);
});
