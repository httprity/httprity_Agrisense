import { retrieveCitations } from "../src/lib/rag/retriever";
import { CROPS } from "../src/data/crops";

const shapes: [string, (c: any) => string][] = [
  ["current", (c) => `${c.name} Kharif-2 (Aman / monsoon) clay-loam soil suitability water requirement fertilizer`],
  ["crop-first", (c) => `${c.name} ${c.category} cultivation fertilizer dose yield`],
  ["crop+local", (c) => `${c.name} ${c.localName ?? ""} ${c.category} crop production guide`],
];

(async () => {
  for (const [label, q] of shapes) {
    const picks = new Set<string>();
    const rows: string[] = [];
    for (const c of CROPS.slice(0, 6)) {
      const cites = await retrieveCitations(q(c), 2);
      const titles = cites.map((x) => x.title.slice(0, 30));
      picks.add(JSON.stringify(titles));
      rows.push(`    ${c.id.padEnd(11)} → ${titles.join(" | ")}`);
    }
    console.log(`\n── ${label} — ${picks.size}/6 distinct citation sets`);
    rows.forEach((r) => console.log(r));
  }
})();
