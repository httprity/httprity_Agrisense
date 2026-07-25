import { CROPS } from "../src/data/crops";
import { KB_DOCS } from "../src/data/knowledge";

console.log("--- crop.sources sample ---");
for (const c of CROPS.slice(0, 3)) console.log(" ", c.id, JSON.stringify(c.sources));
const pageRe = /p\.\s?\d+|pp\.\s?\d+|page\s?\d+/i;
const withPage = CROPS.filter((c) => pageRe.test(JSON.stringify(c.sources || {})));
console.log(`crops with page-cited sources: ${withPage.length}/${CROPS.length}`);
console.log("\n--- KB docs ---");
for (const d of KB_DOCS) {
  console.log(` ${pageRe.test(d.source || "") || pageRe.test(d.text) ? "PAGE" : "----"}  ${d.id} | ${(d.source || "").slice(0, 80)}`);
}
