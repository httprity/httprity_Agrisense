import test from "node:test";
import assert from "node:assert/strict";
import { CROPS, findCrop, MAUND_KG } from "../src/data/crops";

// Data-quality checks so the knowledge base stays internally consistent.

test("there are at least 8 crops across all seasons", () => {
  assert.ok(CROPS.length >= 8);
  const seasons = new Set(CROPS.flatMap((c) => c.seasons));
  assert.ok(seasons.size >= 3, "should cover all three seasons");
});

test("every crop has positive costs, yield, price and duration", () => {
  for (const c of CROPS) {
    const totalCost = Object.values(c.costs).reduce((a, b) => a + b, 0);
    assert.ok(totalCost > 0, `${c.name} has no cost`);
    assert.ok(c.expectedYieldMaundPerAcre > 0, `${c.name} has no yield`);
    assert.ok(c.farmgatePriceBdtPerMaund > 0, `${c.name} has no price`);
    assert.ok(c.durationDays > 30, `${c.name} duration too short`);
    assert.ok(c.soilFit.length > 0 && c.seasons.length > 0);
    assert.ok(c.commonPests.length > 0 && c.commonDiseases.length > 0);
  }
});

test("crop ids are unique", () => {
  const ids = CROPS.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length);
});

test("findCrop resolves by id, name and partial", () => {
  assert.equal(findCrop("boro-rice")?.id, "boro-rice");
  assert.equal(findCrop("Potato")?.id, "potato");
  assert.ok(findCrop("wheat")?.id === "wheat");
  assert.equal(MAUND_KG, 37.32);
});
