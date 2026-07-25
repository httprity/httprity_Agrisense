export {};
/* Live end-to-end verification of the Tier-0 fixes */
const B = "http://localhost:3001";

async function run(farmId: string, message: string) {
  const res = await fetch(`${B}/api/agent`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ farmId, message, lang: "en", mode: "judge" }),
  });
  const reader = res.body!.getReader(); const dec = new TextDecoder();
  let buf = "", answer = ""; const tools: string[] = []; const errors: string[] = [];
  while (true) {
    const { done, value } = await reader.read(); if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split("\n"); buf = lines.pop() || "";
    for (const l of lines) {
      if (!l.trim()) continue; let ev: any; try { ev = JSON.parse(l); } catch { continue; }
      if (ev.type === "trace" && ev.step.type === "tool_call") tools.push(ev.step.tool);
      if (ev.type === "trace" && ev.step.type === "error") errors.push(ev.step.label);
      if (ev.type === "answer") answer = ev.text;
    }
  }
  return { tools, answer, errors };
}
const newFarm = async () => (await (await fetch(`${B}/api/farm`, { method: "POST" })).json()).farmId as string;
const farmRec = async (id: string) => (await (await fetch(`${B}/api/farm?id=${id}`)).json());

(async () => {
  // ── Tier 0 #3/#5: the exact phrasing that used to break the ranking ──
  console.log("═══ #3/#5 — budget phrasing that previously produced Potato-in-monsoon ═══");
  const f1 = await newFarm();
  const r1 = await run(f1, "I have 2 acres of clay-loam soil in Rangpur. Rainfed, budget 65000 taka, Aman season.");
  const rec1 = await farmRec(f1);
  const fin = rec1.artifacts?.financials;
  console.log(`  stored budget : ${JSON.stringify(rec1.profile.budgetBDT)}`);
  console.log(`  selected crop : ${rec1.artifacts?.selectedCropId}`);
  console.log(`  financials    : ${fin?.crop} — cost ৳${fin?.totalCostBdt}, profit ৳${fin?.netProfitBdt}, withinBudget=${fin?.withinBudget}`);
  const scores = (rec1.artifacts?.recommendations ?? []).map((r: any) => r.suitabilityScore);
  console.log(`  scores        : ${JSON.stringify(scores)}`);
  console.log(`  ${rec1.profile.budgetBDT === 65000 ? "✓" : "✗"} budget stored as a real number`);
  console.log(`  ${rec1.artifacts?.selectedCropId === "aman-rice" ? "✓" : "✗"} in-season crop selected`);
  console.log(`  ${scores.every((s: any) => Number.isFinite(s)) ? "✓" : "✗"} all suitability scores finite`);
  console.log(`  ${fin?.totalCostBdt <= 65000 ? "✓" : "✗"} plan fits the stated budget`);

  // ── Tier 0 #7: per-crop citations ──
  console.log("\n═══ #7 — are citations per-crop, or one set pasted onto every row? ═══");
  const recs = rec1.artifacts?.recommendations ?? [];
  for (const r of recs.slice(0, 4)) {
    console.log(`  ${r.crop.name.padEnd(14)} → ${(r.citations ?? []).map((c: any) => c.title.slice(0, 34)).join(" | ")}`);
  }
  const sets = new Set(recs.map((r: any) => JSON.stringify((r.citations ?? []).map((c: any) => c.title))));
  console.log(`  ${sets.size > 1 ? "✓" : "✗"} distinct citation sets across crops: ${sets.size}/${recs.length}`);

  // ── Tier 0 #2: weather failure must be disclosed ──
  console.log("\n═══ #2 — unreachable location: is the fallback disclosed? ═══");
  const f2 = await newFarm();
  const r2 = await run(f2, "My farm is in Zzyzxville, 2 acres, loamy soil, moderate water, budget 50000, Rabi season.");
  const rec2 = await farmRec(f2);
  console.log(`  location stored : ${JSON.stringify(rec2.profile.location ?? null)}`);
  console.log(`  weather artifact: ${!!rec2.artifacts?.weather}`);
  console.log(`  answer: ${r2.answer.slice(0, 300).replace(/\n/g, " ")}`);
  const discloses = /could not|couldn'?t|unavailable|not reach|seasonal norm|typical .*weather|no live/i.test(r2.answer);
  console.log(`  ${!rec2.profile.location ? "✓" : "✗"} bogus location not persisted`);
  console.log(`  ${discloses ? "✓" : "✗"} answer discloses that no live forecast was used`);

  // ── Tier 0 #1: intake still works ──
  console.log("\n═══ #1 — vague opener still triggers targeted follow-ups ═══");
  const f3 = await newFarm();
  const r3 = await run(f3, "I want to farm something. Help me.");
  const asks = ["location", "size", "soil", "water", "budget", "season"].filter((k) => new RegExp(k, "i").test(r3.answer));
  console.log(`  asks about: ${asks.join(", ")}`);
  console.log(`  ${asks.length >= 4 ? "✓" : "✗"} asks for the missing fields`);
})();
