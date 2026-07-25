import { executeTool } from "../src/lib/agent/tools";
import { extractProfile } from "../src/lib/agent/extract";
import type { AgentContext } from "../src/lib/agent/types";

const ctx = (): AgentContext => ({
  farmId: "repro2_" + Math.random().toString(36).slice(2, 8), runId: "r", lang: "en", mode: "detailed",
  profile: { id: "p", createdAt: "", updatedAt: "" }, artifacts: {}, trace: [], traceIndex: 0, emit: () => {},
});

(async () => {
  // 1. only budgetBDT:null
  const a = ctx();
  await executeTool("update_farm_profile", { budgetBDT: null } as any, a);
  console.log("patch {budgetBDT:null}          → profile.budgetBDT =", JSON.stringify(a.profile.budgetBDT));

  // 2. budget set first, then a null patch
  const b = ctx();
  await executeTool("update_farm_profile", { budgetBDT: 65000 } as any, b);
  await executeTool("update_farm_profile", { budgetBDT: null } as any, b);
  console.log("65000 then {budgetBDT:null}     → profile.budgetBDT =", JSON.stringify(b.profile.budgetBDT));

  // 3. the real extracted patch
  const c = ctx();
  const p = extractProfile("Rainfed, budget 65000 taka, Aman season.");
  console.log("extracted patch                 =", JSON.stringify(p));
  await executeTool("update_farm_profile", p as any, c);
  console.log("after applying it               → profile.budgetBDT =", JSON.stringify(c.profile.budgetBDT));

  // 4. what does extract do with other budget phrasings?
  console.log("\n--- budget phrasing matrix ---");
  const phrasings = [
    "budget 65000 taka", "budget ৳65,000", "my budget is 65000", "budget of 65,000 BDT",
    "budget 65000", "I have 65000 taka budget", "৳65000 budget", "budget: 65000 tk",
    "বাজেট ৬৫০০০ টাকা", "budget 65 thousand taka", "budget one lakh",
  ];
  for (const s of phrasings) {
    const r = extractProfile(s);
    const v = r.budgetBDT;
    console.log(`  ${JSON.stringify(s).padEnd(32)} → budgetBDT = ${JSON.stringify(v)}${v === null ? "   ⚠ NULL" : v === undefined ? "   (not detected)" : ""}`);
  }
})();
