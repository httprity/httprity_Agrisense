import { extractProfile } from "../src/lib/agent/extract";
import { computeFinancials } from "../src/lib/domain/financials";
import { CROPS } from "../src/data/crops";

const p: any = extractProfile("Rainfed, budget 65000 taka, Aman season.");
console.log("full sentence  → typeof:", typeof p.budgetBDT, "| isNaN:", Number.isNaN(p.budgetBDT), "| value:", String(p.budgetBDT));
const q: any = extractProfile("budget 65000 taka");
console.log("phrase alone   → typeof:", typeof q.budgetBDT, "| value:", String(q.budgetBDT));

console.log("\n--- downstream impact of a NaN budget ---");
const rice = CROPS.find((c) => c.id === "aman-rice")!;
const f = computeFinancials(rice, 2, { budgetBdt: p.budgetBDT });
console.log("  totalCost:", f.totalCostBdt, "| budgetBdt:", String(f.budgetBdt), "| withinBudget:", f.withinBudget);
console.log("  → farmer over budget is reported as:", f.withinBudget ? "WITHIN BUDGET (wrong)" : "over budget");

console.log("\n--- which sentence shapes break it ---");
for (const s of [
  "Rainfed, budget 65000 taka, Aman season.",
  "budget 65000 taka, Aman season",
  "Rainfed, budget 65000 taka",
  "budget 65000 taka and rainfed",
  "I have 2 acres in Rangpur, rainfed, ৳65,000 budget, for the Aman monsoon season.",
]) {
  const r: any = extractProfile(s);
  const bad = Number.isNaN(r.budgetBDT);
  console.log(`  ${bad ? "⚠ NaN " : "  ok  "} ${JSON.stringify(s).slice(0, 62)} → ${String(r.budgetBDT)}`);
}
