/* Reproduce the budget-null regression */
import { extractProfile } from "../src/lib/agent/extract";
import { executeTool } from "../src/lib/agent/tools";
import type { AgentContext } from "../src/lib/agent/types";

const msgs = [
  "I want to farm something this year. Help me.",
  "Rangpur, 2 acres, clay-loam soil.",
  "Rainfed, budget 65000 taka, Aman season.",
  "What did I tell you about my farm?",
  "Actually I want to plant jute instead. Redo the plan.",
];
console.log("--- extractProfile() per message ---");
for (const m of msgs) {
  const p = extractProfile(m);
  const hasNull = Object.entries(p).filter(([, v]) => v === null);
  console.log(`  "${m.slice(0, 42)}…" → ${JSON.stringify(p)}${hasNull.length ? "   ⚠ NULL VALUES" : ""}`);
}

console.log("\n--- simulating the profile through update_farm_profile ---");
function ctx(): AgentContext {
  return {
    farmId: "repro_" + Date.now(), runId: "r", lang: "en", mode: "detailed",
    profile: { id: "p", createdAt: "", updatedAt: "" }, artifacts: {}, trace: [], traceIndex: 0, emit: () => {},
  };
}
(async () => {
  const c = ctx();
  for (const m of msgs) {
    const patch = extractProfile(m);
    if (Object.keys(patch).length > 0) await executeTool("update_farm_profile", patch as any, c);
    console.log(`  after "${m.slice(0, 34)}…" → budget=${JSON.stringify(c.profile.budgetBDT)} size=${c.profile.farmSizeAcres} season=${c.profile.targetSeason ?? "-"}`);
  }
  console.log("\n  FINAL budgetBDT =", JSON.stringify(c.profile.budgetBDT));

  // isolate: does a bare extract of msg 5 wipe the budget?
  const c2 = ctx();
  await executeTool("update_farm_profile", { budgetBDT: 65000 } as any, c2);
  console.log("\n  set budget 65000 →", c2.profile.budgetBDT);
  const p5 = extractProfile(msgs[4]);
  console.log("  extract(msg5) =", JSON.stringify(p5));
  if (Object.keys(p5).length > 0) await executeTool("update_farm_profile", p5 as any, c2);
  console.log("  after applying msg5 patch → budget =", JSON.stringify(c2.profile.budgetBDT));
})();
