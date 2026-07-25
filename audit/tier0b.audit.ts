import { CROPS } from "../src/data/crops";
import { generateSeasonPlan } from "../src/lib/domain/seasonPlanner";
import { generateFertilizerPlan } from "../src/lib/domain/fertilizer";
import { nextSowingDate } from "../src/lib/domain/season";

const today = new Date("2026-07-24T00:00:00Z");
const PEST = /pest|insect|scout|disease|blight|blast|borer|aphid|midge|mite|thrip|ipm/i;
const WEED = /weed/i;
const FERT = /fertil|urea|nitrogen|top-?dress|basal|npk|tsp|mop/i;

console.log("Per crop: does the CALENDAR (stage titles + actions) cover weed & pest checkpoints,");
console.log("and does the FERTILIZER SCHEDULE supply dated fertilizer events?\n");
for (const c of CROPS) {
  const start = nextSowingDate(c.id, c.seasons[0], today);
  const plan = generateSeasonPlan(c, start);
  const blob = plan.stages.map((s) => s.title + " " + s.actions.join(" ")).join(" | ");
  const fert = generateFertilizerPlan(c, 1, start);
  const hasPest = PEST.test(blob);
  const hasWeed = WEED.test(blob);
  const hasFertStage = FERT.test(blob);
  const fertDoses = fert.doses.length;
  const irrig = fert.irrigation.length;
  const ok = hasPest && hasWeed && fertDoses > 0 && irrig > 0;
  console.log(
    `  ${ok ? "✓" : "⚠"} ${c.id.padEnd(11)} pest=${hasPest ? "Y" : "N"} weed=${hasWeed ? "Y" : "N"} ` +
    `fertInCalendar=${hasFertStage ? "Y" : "N"} fertDoses=${String(fertDoses).padStart(2)} irrigEvents=${irrig}`
  );
  if (!hasPest || !hasWeed) {
    console.log(`      stages: ${plan.stages.map((s) => s.title).join(" → ")}`);
  }
}
