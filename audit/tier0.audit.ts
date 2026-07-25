/* Tier-0/1 checklist verification */
import { CROPS } from "../src/data/crops";
import { generateSeasonPlan } from "../src/lib/domain/seasonPlanner";
import { generateFertilizerPlan } from "../src/lib/domain/fertilizer";
import { nextSowingDate } from "../src/lib/domain/season";

const today = new Date("2026-07-24T00:00:00Z");
const REQUIRED = ["land-prep", "sowing", "fertilizer", "irrigation", "weeding", "pest-check", "harvest"];

console.log("── Tier 0 #4: does every crop's calendar cover all required checkpoints? ──");
let allOk = true;
for (const c of CROPS) {
  const start = nextSowingDate(c.id, c.seasons[0], today);
  const plan = generateSeasonPlan(c, start);
  const cats = new Set(plan.stages.map((s) => s.category));
  const missing = REQUIRED.filter((r) => !cats.has(r as any));
  if (missing.length) allOk = false;
  console.log(`  ${missing.length ? "⚠" : "✓"} ${c.id.padEnd(11)} stages=${plan.stages.length} ${missing.length ? "MISSING: " + missing.join(", ") : ""}`);
}
console.log(`  → all crops complete: ${allOk}`);

console.log("\n── Tier 1: fertilizer scheduler — quantities / stage timing / organic / cost ──");
const rice = CROPS.find((c) => c.id === "aman-rice")!;
const fp = generateFertilizerPlan(rice, 2, nextSowingDate("aman-rice", rice.seasons[0], today));
for (const d of fp.doses.slice(0, 4)) {
  console.log(`  ${d.product.padEnd(7)} ${String(d.kgPerAcre).padStart(5)}kg/ac  total ${String(d.totalKg).padStart(5)}kg  ৳${String(d.costBdt).padStart(5)}  ${d.targetDate}  stage="${d.stage}"  organic="${(d.organicAlternative || "—").slice(0, 34)}"`);
}
console.log(`  irrigation events: ${fp.irrigation.length} → ${fp.irrigation.map((i) => `${i.stage}@${i.targetDate}(${i.depthMm}mm)`).join(", ")}`);

console.log("\n── Tier 1: is fertilizer tied to SOIL as well as crop? ──");
// FRG doses come from the crop record only; check whether soil type is an input anywhere
const src = require("fs").readFileSync("src/lib/domain/fertilizer.ts", "utf8");
const usesSoil = /soilType|profile\.soil|soil\b/i.test(src);
console.log(`  fertilizer.ts references soil type: ${usesSoil}`);
console.log(`  generateFertilizerPlan signature params: crop, areaAcres, startDate, weather  → no soil argument`);

console.log("\n── Tier 1: proactive weather-triggered advice present? ──");
const withWeather = generateFertilizerPlan(rice, 2, nextSowingDate("aman-rice", rice.seasons[0], today), {
  location: { name: "X", latitude: 25, longitude: 89 }, fetchedAt: "", source: "test",
  current: { temperatureC: 30, humidityPct: 80, rainMm: 0, windKmh: 5 },
  daily: Array.from({ length: 30 }, (_, i) => ({
    date: new Date(Date.UTC(2026, 6, 24 + i)).toISOString().slice(0, 10),
    tMaxC: 32, tMinC: 26, rainMm: i === 25 ? 45 : 2, rainProbPct: 80, windKmh: 8, humidityPct: 85,
  })),
  summary: { totalRainMm7d: 14, avgTMaxC: 32, avgTMinC: 26, heavyRainDays: ["2026-08-18"], dryStreakDays: 0 },
} as any);
const adj = withWeather.doses.filter((d) => d.weatherAdjustment);
console.log(`  doses carrying a weather adjustment: ${adj.length}`);
if (adj[0]) console.log(`  e.g. ${adj[0].product} ${adj[0].targetDate}: ${adj[0].weatherAdjustment!.slice(0, 120)}`);
