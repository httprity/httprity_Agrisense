import type { CropRecord, PlanStage } from "@/lib/types";

// ─────────────────────────────────────────────────────────────────────────────
// Crop-specific phenology.
// Replaces the one-size-fits-all season/fertilizer template with growth-stage
// models per crop type (rice, maize, wheat, pulse, tuber, oilseed, fibre, spice).
// Pulses fix their own nitrogen, so they get a single starter dose — not three
// urea top-dressings.
// ─────────────────────────────────────────────────────────────────────────────

export type PhenologyType =
  | "rice"
  | "maize"
  | "wheat"
  | "pulse"
  | "tuber"
  | "oilseed"
  | "fibre"
  | "spice";

export function phenologyType(crop: CropRecord): PhenologyType {
  if (crop.id.includes("rice")) return "rice";
  if (crop.id === "maize") return "maize";
  if (crop.id === "wheat") return "wheat";
  if (crop.category === "Pulse") return "pulse";
  if (crop.category === "Tuber") return "tuber";
  if (crop.category === "Oilseed") return "oilseed";
  if (crop.category === "Fibre") return "fibre";
  if (crop.category === "Spice") return "spice";
  return "wheat"; // safe cereal-style default
}

export interface StageTemplate {
  key: string;
  title: string;
  category: PlanStage["category"];
  atFraction: number; // fraction of duration; negative = before sowing
  spanDays: number;
  actions: string[];
}

const LAND_PREP: StageTemplate = {
  key: "land-prep",
  title: "Land preparation",
  category: "land-prep",
  atFraction: -0.05,
  spanDays: 7,
  actions: ["Plough and laddering to a fine tilth", "Level the field", "Incorporate decomposed cow dung / organic matter"],
};

export const STAGE_TEMPLATES: Record<PhenologyType, StageTemplate[]> = {
  rice: [
    LAND_PREP,
    { key: "transplant", title: "Transplanting", category: "sowing", atFraction: 0, spanDays: 4, actions: ["Transplant 20–25 day seedlings at recommended spacing", "Apply basal: full TSP + Gypsum + part MOP"] },
    { key: "tillering", title: "Early tillering + 1st N", category: "fertilizer", atFraction: 0.18, spanDays: 4, actions: ["Apply 1st urea split", "Keep 2–5 cm standing water"] },
    { key: "max-tillering", title: "Max tillering + weeding", category: "weeding", atFraction: 0.33, spanDays: 5, actions: ["Weed before canopy closes", "Apply 2nd urea + remaining MOP"] },
    { key: "pest-scout", title: "Pest & disease checkpoint", category: "pest-check", atFraction: 0.45, spanDays: 6, actions: ["Scout for stem borer dead-hearts and brown planthopper at the tiller base", "Check for sheath blight lesions in the canopy", "Spray only above the economic threshold — follow DAE advice"] },
    { key: "panicle", title: "Panicle initiation + final N", category: "fertilizer", atFraction: 0.55, spanDays: 4, actions: ["Apply final urea at PI (most yield-critical N)", "Do NOT let the field dry"] },
    { key: "flowering", title: "Flowering (peak water)", category: "irrigation", atFraction: 0.7, spanDays: 7, actions: ["Maintain water — most drought-sensitive stage", "Scout for neck blast & brown planthopper"] },
    { key: "ripening", title: "Ripening & drainage", category: "irrigation", atFraction: 0.9, spanDays: 6, actions: ["Drain the field 7–10 days before harvest"] },
    { key: "harvest", title: "Harvest", category: "harvest", atFraction: 1, spanDays: 7, actions: ["Harvest at maturity", "Dry grain to 12–14% moisture before storage"] },
  ],
  maize: [
    LAND_PREP,
    { key: "sowing", title: "Sowing", category: "sowing", atFraction: 0, spanDays: 4, actions: ["Sow at spacing/depth", "Apply basal P + K + part N"] },
    { key: "emergence", title: "Emergence & gap-filling", category: "irrigation", atFraction: 0.08, spanDays: 4, actions: ["Ensure moisture for even emergence", "Gap-fill missing hills"] },
    { key: "weeding", title: "First weeding & earthing-up", category: "weeding", atFraction: 0.18, spanDays: 5, actions: ["Weed early — maize is very weak against weeds in the first 30 days", "Earth up around the base to anchor the plants"] },
    { key: "knee-high", title: "Knee-high (V6) + 1st N", category: "fertilizer", atFraction: 0.28, spanDays: 4, actions: ["Apply 1st N top-dress", "Scout the whorl for fall armyworm egg masses"] },
    { key: "tasseling", title: "Tasseling/silking (peak water) + final N", category: "fertilizer", atFraction: 0.55, spanDays: 6, actions: ["Peak irrigation at tasseling/silking", "Apply final N split"] },
    { key: "grain-fill", title: "Grain fill", category: "irrigation", atFraction: 0.75, spanDays: 7, actions: ["Maintain moisture for kernel filling"] },
    { key: "maturity", title: "Maturity (black layer)", category: "irrigation", atFraction: 0.92, spanDays: 5, actions: ["Stop irrigation at black-layer"] },
    { key: "harvest", title: "Harvest", category: "harvest", atFraction: 1, spanDays: 7, actions: ["Harvest at ~20% moisture", "Dry cobs / shelled grain"] },
  ],
  wheat: [
    LAND_PREP,
    { key: "sowing", title: "Timely sowing", category: "sowing", atFraction: 0, spanDays: 4, actions: ["Sow on time (late sowing sharply cuts yield)", "Apply basal (≈⅔ N + full P/K/S)"] },
    { key: "cri", title: "Crown-root initiation (critical irrigation) + N", category: "irrigation", atFraction: 0.18, spanDays: 4, actions: ["First irrigation at CRI (18–21 DAS) — most critical", "Apply remaining N"] },
    { key: "tillering", title: "Tillering", category: "weeding", atFraction: 0.32, spanDays: 5, actions: ["Weed", "Second irrigation if dry"] },
    { key: "heading", title: "Booting/heading — wheat blast watch", category: "pest-check", atFraction: 0.55, spanDays: 5, actions: ["Scout for wheat blast at heading in warm humid spells", "Irrigate at booting"] },
    { key: "grain-fill", title: "Grain filling", category: "irrigation", atFraction: 0.75, spanDays: 6, actions: ["Milk/dough-stage irrigation"] },
    { key: "maturity", title: "Maturity", category: "irrigation", atFraction: 0.92, spanDays: 4, actions: ["Stop irrigation before harvest"] },
    { key: "harvest", title: "Harvest", category: "harvest", atFraction: 1, spanDays: 6, actions: ["Harvest at maturity, dry to safe moisture"] },
  ],
  pulse: [
    LAND_PREP,
    { key: "sowing", title: "Sowing", category: "sowing", atFraction: 0, spanDays: 4, actions: ["Sow (relay/broadcast/line)", "Apply single basal: small starter N + full P/K/S (crop fixes its own N)"] },
    { key: "establishment", title: "Establishment", category: "irrigation", atFraction: 0.15, spanDays: 5, actions: ["Light irrigation only if dry", "First weeding"] },
    { key: "vegetative", title: "Vegetative & weeding", category: "weeding", atFraction: 0.32, spanDays: 5, actions: ["Weed", "Conserve natural enemies (avoid needless spraying)"] },
    { key: "flowering", title: "Flowering (critical) — aphid watch", category: "pest-check", atFraction: 0.5, spanDays: 6, actions: ["Light irrigation at flowering is the key yield driver", "Scout for aphids / pod borer"] },
    { key: "pod-fill", title: "Pod formation & fill", category: "pest-check", atFraction: 0.7, spanDays: 6, actions: ["Protect developing pods", "Scout for pod borer"] },
    { key: "maturity", title: "Maturity", category: "irrigation", atFraction: 0.9, spanDays: 5, actions: ["Withhold water for even maturity"] },
    { key: "harvest", title: "Harvest", category: "harvest", atFraction: 1, spanDays: 6, actions: ["Harvest when pods dry", "Store hermetically to stop bruchid beetles"] },
  ],
  tuber: [
    LAND_PREP,
    { key: "planting", title: "Planting seed tubers", category: "sowing", atFraction: 0, spanDays: 4, actions: ["Plant certified seed tubers on ridges", "Apply basal: part N + full P/K/S"] },
    { key: "emergence", title: "Emergence", category: "irrigation", atFraction: 0.15, spanDays: 4, actions: ["Light irrigation for a uniform stand"] },
    { key: "weeding", title: "Weeding before earthing-up", category: "weeding", atFraction: 0.22, spanDays: 5, actions: ["Weed between the ridges while the canopy is still open", "Remove volunteer/diseased plants before ridging"] },
    { key: "earthing", title: "Earthing-up + tuber initiation + N", category: "fertilizer", atFraction: 0.3, spanDays: 5, actions: ["Earthing-up (ridging) to boost tuber set & prevent greening", "Apply N top-dress"] },
    { key: "bulking", title: "Tuber bulking (steady moisture)", category: "irrigation", atFraction: 0.5, spanDays: 7, actions: ["Keep steady soil moisture — most yield-critical", "Avoid waterlogging"] },
    { key: "late-blight", title: "Late-blight watch", category: "pest-check", atFraction: 0.65, spanDays: 5, actions: ["Apply protectant (Mancozeb) BEFORE disease in cool, wet, foggy weather", "Switch to systemic once present"] },
    { key: "dehaulm", title: "Dehaulming", category: "irrigation", atFraction: 0.88, spanDays: 4, actions: ["Stop irrigation ~10 days before harvest", "Cut haulms to firm the skin"] },
    { key: "harvest", title: "Harvest", category: "harvest", atFraction: 1, spanDays: 6, actions: ["Harvest, cure and grade", "Sell strategically — potato is glut-prone at harvest"] },
  ],
  oilseed: [
    LAND_PREP,
    { key: "sowing", title: "Sowing", category: "sowing", atFraction: 0, spanDays: 4, actions: ["Broadcast/line sow", "Apply basal: part N + full P/K + Gypsum (sulphur-responsive)"] },
    { key: "establishment", title: "Establishment", category: "irrigation", atFraction: 0.15, spanDays: 4, actions: ["Thin to spacing", "Light irrigation if dry"] },
    { key: "weeding", title: "Weeding", category: "weeding", atFraction: 0.22, spanDays: 5, actions: ["Weed once at the rosette stage — mustard cannot compete after canopy closure"] },
    { key: "rosette", title: "Vegetative/rosette + N", category: "fertilizer", atFraction: 0.3, spanDays: 5, actions: ["Apply N top-dress"] },
    { key: "flowering", title: "Flowering — mustard aphid watch", category: "pest-check", atFraction: 0.5, spanDays: 6, actions: ["Irrigate at flowering", "Scout for mustard aphid & Alternaria blight"] },
    { key: "siliqua", title: "Siliqua (pod) filling", category: "irrigation", atFraction: 0.72, spanDays: 6, actions: ["Moisture for pod filling"] },
    { key: "maturity", title: "Maturity", category: "irrigation", atFraction: 0.9, spanDays: 4, actions: ["Withhold water before harvest"] },
    { key: "harvest", title: "Harvest", category: "harvest", atFraction: 1, spanDays: 6, actions: ["Harvest before shattering", "Dry and thresh"] },
  ],
  fibre: [
    LAND_PREP,
    { key: "sowing", title: "Sowing", category: "sowing", atFraction: 0, spanDays: 4, actions: ["Broadcast/line sow", "Apply basal fertilizer"] },
    { key: "thinning", title: "Thinning & weeding", category: "weeding", atFraction: 0.15, spanDays: 6, actions: ["Thin to spacing", "First weeding (jute is weed-sensitive early)"] },
    { key: "vegetative", title: "Vegetative + N", category: "fertilizer", atFraction: 0.35, spanDays: 5, actions: ["Apply N top-dress for stem/fibre growth"] },
    { key: "pest-scout", title: "Pest & disease checkpoint", category: "pest-check", atFraction: 0.45, spanDays: 6, actions: ["Scout for jute semilooper and stem weevil on the upper leaves", "Check the stem base for stem rot in wet spells", "Hand-pick larvae at low pressure before spraying"] },
    { key: "elongation", title: "Fibre elongation (peak water)", category: "irrigation", atFraction: 0.6, spanDays: 7, actions: ["Peak-growth moisture for fibre length"] },
    { key: "maturity", title: "Maturity", category: "irrigation", atFraction: 0.85, spanDays: 5, actions: ["Prepare for harvest at flowering–early podding"] },
    { key: "harvest", title: "Harvest & retting", category: "harvest", atFraction: 1, spanDays: 8, actions: ["Cut, then ret in clean standing water", "Wash and dry fibre"] },
  ],
  spice: [
    { key: "nursery", title: "Nursery raising", category: "land-prep", atFraction: -0.1, spanDays: 10, actions: ["Raise seedlings on a raised, treated seedbed", "Guard against damping-off"] },
    { key: "transplant", title: "Transplanting", category: "sowing", atFraction: 0, spanDays: 4, actions: ["Transplant healthy seedlings", "Apply basal fertilizer"] },
    { key: "establishment", title: "Establishment", category: "irrigation", atFraction: 0.12, spanDays: 5, actions: ["Light frequent irrigation", "Avoid waterlogging"] },
    { key: "weeding", title: "Weeding & mulching", category: "weeding", atFraction: 0.2, spanDays: 6, actions: ["Weed between the rows", "Mulch to hold moisture and suppress regrowth"] },
    { key: "vegetative", title: "Vegetative + N — thrips/mite watch", category: "fertilizer", atFraction: 0.3, spanDays: 6, actions: ["Apply N top-dress", "Scout for thrips & mites (leaf curl vectors)"] },
    { key: "flowering", title: "Flowering", category: "pest-check", atFraction: 0.45, spanDays: 6, actions: ["Steady moisture at flowering", "Scout for fruit borer"] },
    { key: "fruiting", title: "Fruiting — anthracnose watch", category: "pest-check", atFraction: 0.65, spanDays: 8, actions: ["Protect fruit from anthracnose & fruit borer", "Begin multiple pickings"] },
    { key: "harvest", title: "Peak harvest (multiple pickings)", category: "harvest", atFraction: 1, spanDays: 20, actions: ["Pick repeatedly at colour break / red-ripe", "Dry for storage or sell fresh"] },
  ],
};

export interface FertSplit {
  stage: string;
  fraction: number;
  urea: number; // fraction of total urea
  tsp: number;
  mop: number;
  gypsum: number;
  reasoning: string;
}

const B = (urea: number, tsp: number, mop: number, gypsum: number): FertSplit => ({
  stage: "Basal (at sowing/transplant)",
  fraction: 0,
  urea,
  tsp,
  mop,
  gypsum,
  reasoning: "P (TSP), S (Gypsum) and part of K (MOP) go in at land prep — they move slowly and must be present at rooting.",
});

export const FERT_SPLITS: Record<PhenologyType, FertSplit[]> = {
  rice: [
    B(0, 1, 0.5, 1),
    { stage: "Early tillering", fraction: 0.18, urea: 0.4, tsp: 0, mop: 0, gypsum: 0, reasoning: "First N split drives tillering." },
    { stage: "Max tillering", fraction: 0.33, urea: 0.3, tsp: 0, mop: 0.5, gypsum: 0, reasoning: "Second N + remaining K for canopy & stem strength." },
    { stage: "Panicle initiation", fraction: 0.55, urea: 0.3, tsp: 0, mop: 0, gypsum: 0, reasoning: "Final N at PI feeds grain formation; splitting cuts leaching loss." },
  ],
  maize: [
    B(0.25, 1, 0.5, 1),
    { stage: "Knee-high (V6)", fraction: 0.28, urea: 0.45, tsp: 0, mop: 0.5, gypsum: 0, reasoning: "Maize is a heavy N feeder; big split at rapid growth." },
    { stage: "Tasseling", fraction: 0.55, urea: 0.3, tsp: 0, mop: 0, gypsum: 0, reasoning: "Final N at tasseling supports grain fill." },
  ],
  wheat: [
    B(0.5, 1, 1, 1),
    { stage: "Crown-root initiation", fraction: 0.18, urea: 0.5, tsp: 0, mop: 0, gypsum: 0, reasoning: "Remaining N at CRI with the critical first irrigation." },
  ],
  pulse: [
    { stage: "Single basal (N-fixing crop)", fraction: 0, urea: 1, tsp: 1, mop: 1, gypsum: 1, reasoning: "Pulses fix atmospheric nitrogen via rhizobia, so they need only a SMALL starter dose of urea at sowing plus full P/K/S — no nitrogen top-dressing." },
  ],
  tuber: [
    B(0.5, 1, 0.5, 1),
    { stage: "Earthing-up / tuber initiation", fraction: 0.3, urea: 0.5, tsp: 0, mop: 0.5, gypsum: 0, reasoning: "Second N + remaining K at earthing-up when tubers begin to set." },
  ],
  oilseed: [
    B(0.5, 1, 1, 1),
    { stage: "Vegetative/rosette", fraction: 0.3, urea: 0.5, tsp: 0, mop: 0, gypsum: 0, reasoning: "Remaining N at the rosette stage before bolting." },
  ],
  fibre: [
    B(0.4, 1, 0.5, 1),
    { stage: "Vegetative", fraction: 0.35, urea: 0.6, tsp: 0, mop: 0.5, gypsum: 0, reasoning: "Bulk of N during rapid stem/fibre elongation." },
  ],
  spice: [
    B(0.25, 1, 0.4, 1),
    { stage: "Vegetative", fraction: 0.3, urea: 0.4, tsp: 0, mop: 0.3, gypsum: 0, reasoning: "N for canopy build-up before flowering." },
    { stage: "Fruiting", fraction: 0.6, urea: 0.35, tsp: 0, mop: 0.3, gypsum: 0, reasoning: "Sustains repeated fruiting flushes over the long picking window." },
  ],
};
