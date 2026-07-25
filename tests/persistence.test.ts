import test from "node:test";
import assert from "node:assert/strict";
import { upsertFarm, saveArtifacts, appendMessages, getFarm, deleteFarm } from "../src/lib/memory/store";

// Regression test for the lost-artifact race: many concurrent read-modify-write
// operations on the same farm must NOT clobber each other (the store mutex).

test("concurrent saveArtifacts + appendMessages all survive", async () => {
  const id = "test_race_" + Date.now() + "_" + Math.random().toString(36).slice(2);
  await upsertFarm(id, { farmSizeAcres: 1 });

  const keys = Array.from({ length: 16 }, (_, i) => "art" + i);
  // Fire everything in parallel — this is exactly what parallel tool calls do.
  await Promise.all([
    ...keys.map((k) => saveArtifacts(id, { [k]: { value: k } })),
    appendMessages(id, [{ role: "user", content: "hi" }]),
    appendMessages(id, [{ role: "assistant", content: "hello" }]),
  ]);

  const rec = await getFarm(id);
  assert.ok(rec, "farm record exists");
  for (const k of keys) {
    assert.ok(rec!.artifacts?.[k], `artifact ${k} survived parallel writes`);
  }
  assert.equal(rec!.messages.length, 2, "both messages survived");
  await deleteFarm(id); // keep the shared store clean for demos/deploys
});

test("later saveArtifacts merges without dropping earlier keys", async () => {
  const id = "test_merge_" + Date.now() + "_" + Math.random().toString(36).slice(2);
  await upsertFarm(id, {});
  await saveArtifacts(id, { weather: { t: 30 } });
  await saveArtifacts(id, { financials: { profit: 1000 } });
  const rec = await getFarm(id);
  assert.ok(rec!.artifacts?.weather, "weather retained after second save");
  assert.ok(rec!.artifacts?.financials, "financials added");
  await deleteFarm(id); // keep the shared store clean for demos/deploys
});
