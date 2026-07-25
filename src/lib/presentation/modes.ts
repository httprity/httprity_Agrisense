// ─────────────────────────────────────────────────────────────────────────────
// Presentation layer — how the SAME computed results are shown.
//
// Nothing here computes anything. Every number is read straight out of the
// artifacts the agent already produced (financials, seasonPlan, pests, …); this
// module only chooses which of them to surface, in which language, and with how
// much technical detail.
//
//   farmer   — default. ≤7 bullets, grade-6 reading level, no jargon.
//   detailed — the full output: every number, inline source citations, and a
//              "How I worked this out" tool list. The Agent Trace tab (visible
//              in every mode) shows the raw tool calls behind it.
// ─────────────────────────────────────────────────────────────────────────────

export type PresentationMode = "farmer" | "detailed";
export type Lang = "en" | "bn" | "both";

export const PRESENTATION_MODES: PresentationMode[] = ["farmer", "detailed"];

export const MODE_META: Record<PresentationMode, { icon: string; en: string; bn: string; hint: string }> = {
  farmer: { icon: "🌾", en: "Farmer", bn: "কৃষক", hint: "Plain language, 7 points, no jargon" },
  detailed: { icon: "📋", en: "Detailed", bn: "বিস্তারিত", hint: "Full analysis, all numbers, sources cited inline" },
};

export const LANG_META: Record<Lang, { label: string; title: string }> = {
  en: { label: "EN", title: "English" },
  bn: { label: "বাংলা", title: "Bangla" },
  both: { label: "EN+বাং", title: "English and Bangla together" },
};

// The agent trace stays visible in EVERY mode — it is a required capability, not
// a power-user extra. Only the dense analytic cards are farmer-hidden.
export const showsAnalytics = (m: PresentationMode) => m !== "farmer";
export const hasBangla = (l: Lang) => l === "bn" || l === "both";
export const hasEnglish = (l: Lang) => l === "en" || l === "both";

// ── Bengali lookups used to keep the farmer card readable without an LLM ─────

const MONTHS_EN = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const MONTHS_BN = [
  "জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন",
  "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর",
];

/** Plain-language action per plan stage, so the "do this now" line has a Bangla twin. */
const STAGE_ACTION: Record<string, { en: string; bn: string }> = {
  "land-prep": { en: "Plough and prepare the land.", bn: "জমি চাষ দিয়ে প্রস্তুত করুন।" },
  sowing: { en: "Sow the seed or plant the seedlings.", bn: "বীজ বপন করুন বা চারা রোপণ করুন।" },
  fertilizer: { en: "Apply the fertilizer dose.", bn: "সার প্রয়োগ করুন।" },
  irrigation: { en: "Give the field water.", bn: "জমিতে সেচ দিন।" },
  weeding: { en: "Clear the weeds.", bn: "আগাছা পরিষ্কার করুন।" },
  "pest-check": { en: "Walk the field and check for insects and disease.", bn: "জমি ঘুরে পোকা ও রোগ দেখে নিন।" },
  harvest: { en: "Harvest the crop.", bn: "ফসল কেটে ঘরে তুলুন।" },
};

const RISK_WORD: Record<string, { en: string; bn: string }> = {
  high: { en: "high", bn: "বেশি" },
  medium: { en: "medium", bn: "মাঝারি" },
  low: { en: "low", bn: "কম" },
};

/**
 * The pest data stores prevention as short agronomy phrases ("Avoid excess/late
 * nitrogen"). Farmer mode restates them as one plain instruction in BOTH
 * languages, so the Bengali line never carries an untranslated English fragment
 * and the English line drops the specialist vocabulary. Matched on the first
 * keyword that hits; anything unmatched falls back to a safe generic action.
 */
const GUARD_RULES: { match: RegExp; en: string; bn: string }[] = [
  { match: /resistant|tolerant/i, en: "use a variety that resists it", bn: "রোগ-সহনশীল জাত ব্যবহার করুন" },
  { match: /early planting|timely sowing|synchronous/i, en: "plant early, at the same time as your neighbours", bn: "প্রতিবেশীদের সাথে একই সময়ে আগেভাগে রোপণ করুন" },
  { match: /nitrogen|excess n\b/i, en: "do not give too much urea", bn: "বেশি ইউরিয়া দেবেন না" },
  { match: /pheromone/i, en: "hang pheromone traps in the field", bn: "জমিতে ফেরোমন ফাঁদ ঝুলিয়ে দিন" },
  { match: /sticky trap/i, en: "put up sticky traps", bn: "আঠালো ফাঁদ পেতে দিন" },
  { match: /light trap/i, en: "use a light trap at night", bn: "রাতে আলোক ফাঁদ ব্যবহার করুন" },
  { match: /drain|flood|standing water/i, en: "drain the extra water from the field", bn: "জমি থেকে বাড়তি পানি সরিয়ে দিন" },
  { match: /spacing|airflow|alleyway/i, en: "keep space between the plants for air", bn: "গাছের মাঝে ফাঁক রাখুন যেন বাতাস চলে" },
  { match: /clean seed/i, en: "sow clean, good seed", bn: "পরিষ্কার ও ভালো বীজ বপন করুন" },
  { match: /sanitation|remove|rogue|destroy|clean field|bund/i, en: "keep the field clean and pull out sick plants", bn: "জমি পরিষ্কার রাখুন ও আক্রান্ত গাছ তুলে ফেলুন" },
  { match: /scout|hand-pick|clip|sweep-net|collection/i, en: "walk the field often and pick the insects off", bn: "ঘন ঘন জমি ঘুরে পোকা বেছে ফেলুন" },
  { match: /irrigation|dry stress/i, en: "water the field before it dries out", bn: "জমি শুকিয়ে যাওয়ার আগেই সেচ দিন" },
  { match: /ladybird|spider|natural enemies|predatory|bird perch/i, en: "do not kill the helpful insects and birds", bn: "উপকারী পোকা ও পাখি নষ্ট করবেন না" },
  { match: /balanced|potash|fertilization/i, en: "give balanced fertilizer, not extra", bn: "সুষম সার দিন, বাড়তি নয়" },
  { match: /mulch|intercrop|trap crop/i, en: "use mulch or a trap crop beside it", bn: "মালচ বা ফাঁদ-ফসল ব্যবহার করুন" },
];

function simpleGuard(phrase?: string): { en: string; bn: string } {
  const hit = phrase ? GUARD_RULES.find((r) => r.match.test(phrase)) : undefined;
  return hit ?? { en: "check the field often and act early", bn: "নিয়মিত জমি দেখুন ও দ্রুত ব্যবস্থা নিন" };
}

const taka = (n: number) => "৳" + Math.round(n).toLocaleString("en-IN");

function monthYear(iso: string, bn: boolean): string {
  const d = new Date(iso + "T00:00:00Z");
  if (Number.isNaN(d.getTime())) return iso;
  const m = bn ? MONTHS_BN[d.getUTCMonth()] : MONTHS_EN[d.getUTCMonth()];
  return `${m} ${d.getUTCFullYear()}`;
}

function dayMonth(iso: string, bn: boolean): string {
  const d = new Date(iso + "T00:00:00Z");
  if (Number.isNaN(d.getTime())) return iso;
  const m = bn ? MONTHS_BN[d.getUTCMonth()] : MONTHS_EN[d.getUTCMonth()];
  return `${d.getUTCDate()} ${m}`;
}

export interface FarmerBullet {
  icon: string;
  /** Short label, e.g. "Crop" / "ফসল". */
  labelEn: string;
  labelBn: string;
  /** The one-line answer in each language. */
  en: string;
  bn: string;
  tone?: "good" | "warn";
}

/**
 * Reduce the computed artifacts to at most 7 plain-language bullets.
 *
 * Reads only values that already exist: it never recomputes cost, profit, yield
 * or dates. Returns null until there is a plan to summarize.
 */
export function deriveFarmerSummary(artifacts: Record<string, any>): FarmerBullet[] | null {
  const fin = artifacts.financials;
  const plan = artifacts.seasonPlan;
  const recs: any[] = artifacts.recommendations || [];
  if (!fin && !plan && recs.length === 0) return null;

  const selectedId = artifacts.selectedCropId;
  const chosen = (selectedId && recs.find((r) => r.crop?.id === selectedId)) || recs[0];
  const cropEn: string | undefined = fin?.crop || chosen?.crop?.name || plan?.crop;
  const cropBn: string | undefined = chosen?.crop?.localName;

  const bullets: FarmerBullet[] = [];

  // 1 — recommended crop
  if (cropEn) {
    bullets.push({
      icon: "🌾",
      labelEn: "Grow this",
      labelBn: "এই ফসল করুন",
      en: `Grow ${cropEn} this season.`,
      bn: `এই মৌসুমে ${cropBn || cropEn} চাষ করুন।`,
      tone: "good",
    });
  }

  // 2 — what it costs
  if (fin?.totalCostBdt != null) {
    const acres = fin.areaAcres;
    const land = `${acres} ${acres === 1 ? "acre" : "acres"}`;
    bullets.push({
      icon: "💰",
      labelEn: "Money needed",
      labelBn: "খরচ লাগবে",
      en: `You will spend about ${taka(fin.totalCostBdt)} on your ${land}.`,
      bn: `আপনার ${acres} একর জমিতে খরচ হবে প্রায় ${taka(fin.totalCostBdt)} টাকা।`,
    });
  }

  // 3 — what is left after selling
  if (fin?.netProfitBdt != null) {
    const gain = fin.netProfitBdt >= 0;
    bullets.push({
      icon: gain ? "📈" : "📉",
      labelEn: "Money left over",
      labelBn: "লাভ থাকবে",
      en: gain
        ? `After selling, about ${taka(fin.netProfitBdt)} should be left for you.`
        : `At today's price you may lose about ${taka(Math.abs(fin.netProfitBdt))}. Talk to us before you plant.`,
      bn: gain
        ? `ফসল বিক্রির পর আপনার হাতে থাকবে প্রায় ${taka(fin.netProfitBdt)} টাকা।`
        : `আজকের দামে প্রায় ${taka(Math.abs(fin.netProfitBdt))} টাকা লোকসান হতে পারে। রোপণের আগে আমাদের সাথে কথা বলুন।`,
      tone: gain ? "good" : "warn",
    });
  }

  // 4 — when the money comes in
  if (plan?.harvestDate) {
    bullets.push({
      icon: "📅",
      labelEn: "Harvest time",
      labelBn: "ফসল উঠবে",
      en: `You will harvest around ${monthYear(plan.harvestDate, false)}.`,
      bn: `${monthYear(plan.harvestDate, true)} নাগাদ ফসল ঘরে তুলবেন।`,
    });
  }

  // 5 — the one thing to do next
  const next = nextStage(plan);
  if (next) {
    const act = STAGE_ACTION[next.category] || { en: next.title, bn: next.title };
    bullets.push({
      icon: "👉",
      labelEn: "Do this now",
      labelBn: "এখন যা করবেন",
      en: `${act.en} Start by ${dayMonth(next.startDate, false)}.`,
      bn: `${act.bn} ${dayMonth(next.startDate, true)} তারিখের মধ্যে শুরু করুন।`,
      tone: "good",
    });
  }

  // 6 — the biggest thing that can go wrong
  const risk = topRisk(artifacts, chosen);
  if (risk) bullets.push(risk);

  // 7 — weather warning, only when the forecast actually shows heavy rain
  const heavy: string[] = artifacts.weather?.summary?.heavyRainDays || [];
  if (heavy.length > 0 && bullets.length < 7) {
    bullets.push({
      icon: "🌧️",
      labelEn: "Watch the sky",
      labelBn: "আবহাওয়া খেয়াল রাখুন",
      en: `Heavy rain is expected on ${dayMonth(heavy[0], false)}. Do not spread fertilizer just before it.`,
      bn: `${dayMonth(heavy[0], true)} ভারী বৃষ্টির সম্ভাবনা আছে। তার ঠিক আগে সার ছিটাবেন না।`,
      tone: "warn",
    });
  }

  return bullets.slice(0, 7);
}

/** The next dated step the farmer has not passed yet (falls back to the first). */
function nextStage(plan: any): any | null {
  const stages: any[] = plan?.stages || [];
  if (stages.length === 0) return null;
  const today = new Date().toISOString().slice(0, 10);
  return stages.find((s) => s.startDate >= today) || stages[0];
}

/** Highest-risk pest, else the chosen crop's first warning, else nothing. */
function topRisk(artifacts: Record<string, any>, chosen: any): FarmerBullet | null {
  const pests: any[] = artifacts.pests || [];
  const worst = pests.find((p) => p.riskLevel === "high") || pests.find((p) => p.riskLevel === "medium") || pests[0];
  if (worst) {
    const word = RISK_WORD[worst.riskLevel] || RISK_WORD.medium;
    const guard = simpleGuard(worst.prevention?.[0]);
    return {
      icon: "⚠️",
      labelEn: "Biggest danger",
      labelBn: "সবচেয়ে বড় ঝুঁকি",
      en: `${worst.name} is a ${word.en} danger — ${guard.en}.`,
      bn: `${worst.name}-এর ঝুঁকি ${word.bn} — ${guard.bn}।`,
      tone: "warn",
    };
  }
  const warn = chosen?.warnings?.[0];
  if (warn) {
    return {
      icon: "⚠️",
      labelEn: "Biggest danger",
      labelBn: "সবচেয়ে বড় ঝুঁকি",
      en: warn,
      bn: `খেয়াল রাখুন: ${warn}`,
      tone: "warn",
    };
  }
  return null;
}
