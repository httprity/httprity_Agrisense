export {};
const B = "http://localhost:3001";
const newFarm = async () => (await (await fetch(`${B}/api/farm`, { method: "POST" })).json()).farmId as string;

async function run(farmId: string, message: string) {
  const res = await fetch(`${B}/api/agent`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ farmId, message, lang: "en", mode: "judge" }),
  });
  const reader = res.body!.getReader(); const dec = new TextDecoder();
  let buf = "", answer = "";
  while (true) {
    const { done, value } = await reader.read(); if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split("\n"); buf = lines.pop() || "";
    for (const l of lines) {
      if (!l.trim()) continue; let ev: any; try { ev = JSON.parse(l); } catch { continue; }
      if (ev.type === "answer") answer = ev.text;
    }
  }
  return answer;
}

(async () => {
  console.log("═══ #7 re-check — per-crop citations, live (hybrid RAG) ═══");
  const f = await newFarm();
  await run(f, "I have 2 acres of clay-loam soil in Rangpur. Rainfed, budget 65000 taka, Aman season.");
  const rec = await (await fetch(`${B}/api/farm?id=${f}`)).json();
  const recs = rec.artifacts?.recommendations ?? [];
  for (const r of recs) {
    console.log(`  ${r.crop.name.padEnd(15)} → ${(r.citations ?? []).map((c: any) => c.title.slice(0, 40)).join(" | ")}`);
  }
  const sets = new Set(recs.map((r: any) => JSON.stringify((r.citations ?? []).map((c: any) => c.title))));
  console.log(`  ${sets.size > 1 ? "✓" : "✗"} distinct citation sets: ${sets.size}/${recs.length}`);
  console.log(`  selected crop: ${rec.artifacts?.selectedCropId}, cost ৳${rec.artifacts?.financials?.totalCostBdt}`);

  console.log("\n═══ #4 re-check — calendar checkpoints in the live plan ═══");
  const cats = (rec.artifacts?.seasonPlan?.stages ?? []).map((s: any) => s.category);
  console.log(`  stage categories: ${cats.join(", ")}`);
  for (const need of ["land-prep", "sowing", "fertilizer", "irrigation", "weeding", "pest-check", "harvest"]) {
    console.log(`  ${cats.includes(need) ? "✓" : "✗"} ${need}`);
  }
})();
