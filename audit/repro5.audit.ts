import { extractProfile } from "../src/lib/agent/extract";

console.log("Trigger surface: currency unit immediately followed by a comma\n");
const cases = [
  "budget 65000 taka, Aman season",
  "budget 65000 taka and Aman season",
  "৳65,000 taka, rainfed",
  "50000 tk, loamy soil",
  "my budget is 40000 BDT, clay soil",
  "বাজেট ৬৫০০০ টাকা, আমন মৌসুম",
  "2 acres, 65000 taka, rainfed, Aman",
  "budget 65000 taka. Aman season",
  "I have ৳70,000 BDT, moderate irrigation",
];
let broken = 0;
for (const s of cases) {
  const r: any = extractProfile(s);
  const bad = Number.isNaN(r.budgetBDT);
  if (bad) broken++;
  console.log(`  ${bad ? "⚠ NaN" : "  ok "}  ${JSON.stringify(s)}  → ${String(r.budgetBDT)}`);
}
console.log(`\n  ${broken}/${cases.length} natural phrasings produce NaN`);

console.log("\n--- does the app's own suggestion chip survive? ---");
for (const s of [
  "I have 2 acres of clay-loam soil in Rangpur, rainfed, ৳65,000 budget, for the Aman monsoon season. What should I plant?",
  "I have 2 acres of loamy soil in Bogura, moderate irrigation, ৳70,000 budget, for the Rabi season. What should I plant?",
  "রংপুরে আমার ২ একর এঁটেল-দোআঁশ মাটি, বৃষ্টিনির্ভর, ৬৫,০০০ টাকা বাজেট, আমন মৌসুমের জন্য। কী ফসল লাগাবো?",
]) {
  const r: any = extractProfile(s);
  console.log(`  ${Number.isNaN(r.budgetBDT) ? "⚠ NaN" : "  ok "}  budget=${String(r.budgetBDT)}  ${JSON.stringify(s.slice(0, 46))}`);
}
