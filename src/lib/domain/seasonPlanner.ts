import type { CropRecord, SeasonPlan, PlanStage, WeatherReport } from "@/lib/types";

// ─────────────────────────────────────────────────────────────────────────────
// Season planner — turns a crop + start date into a dated calendar of stages,
// scaled to the crop's real duration and annotated with live-weather notes.
// ─────────────────────────────────────────────────────────────────────────────

interface StageTemplate {
  key: string;
  title: string;
  category: PlanStage["category"];
  atFraction: number; // fraction of duration (0..1); negative = before sowing
  spanDays: number;
  actions: string[];
}

// Generic template that adapts to any field crop by scaling to `durationDays`.
const TEMPLATE: StageTemplate[] = [
  {
    key: "land-prep",
    title: "Land preparation",
    category: "land-prep",
    atFraction: -0.05,
    spanDays: 7,
    actions: [
      "Plough and laddering to a fine tilth",
      "Level the field for even water/nutrient distribution",
      "Incorporate any organic matter / decomposed cow dung",
    ],
  },
  {
    key: "sowing",
    title: "Sowing / transplanting",
    category: "sowing",
    atFraction: 0,
    spanDays: 5,
    actions: [
      "Sow/transplant at the recommended spacing and depth",
      "Apply basal dose: full TSP + full Gypsum + part of MOP",
    ],
  },
  {
    key: "establishment",
    title: "Establishment & first irrigation",
    category: "irrigation",
    atFraction: 0.1,
    spanDays: 4,
    actions: [
      "Maintain light moisture for germination/rooting",
      "First irrigation if no rain (critical early-root stage)",
    ],
  },
  {
    key: "topdress-1",
    title: "1st top-dressing (nitrogen)",
    category: "fertilizer",
    atFraction: 0.18,
    spanDays: 3,
    actions: ["Apply 1st split of Urea", "Ensure standing moisture, not flooding, at application"],
  },
  {
    key: "weeding-1",
    title: "First weeding",
    category: "weeding",
    atFraction: 0.24,
    spanDays: 5,
    actions: ["Hand/mechanical weeding", "Remove early weed competition before canopy closes"],
  },
  {
    key: "topdress-2",
    title: "2nd top-dressing + MOP",
    category: "fertilizer",
    atFraction: 0.36,
    spanDays: 3,
    actions: ["Apply 2nd split of Urea + remaining MOP", "Avoid application right before heavy rain"],
  },
  {
    key: "pest-check-1",
    title: "Pest & disease checkpoint",
    category: "pest-check",
    atFraction: 0.45,
    spanDays: 4,
    actions: ["Scout for stage-typical pests/diseases", "Act on economic threshold, not calendar spraying"],
  },
  {
    key: "reproductive",
    title: "Reproductive stage & peak water",
    category: "irrigation",
    atFraction: 0.6,
    spanDays: 7,
    actions: ["Keep water at peak demand (flowering/tuber/boll fill)", "Apply final Urea split if scheduled"],
  },
  {
    key: "pest-check-2",
    title: "2nd pest & disease checkpoint",
    category: "pest-check",
    atFraction: 0.75,
    spanDays: 4,
    actions: ["Scout for late-season pests/diseases", "Protect the yield-forming organs"],
  },
  {
    key: "ripening",
    title: "Ripening & drainage",
    category: "irrigation",
    atFraction: 0.9,
    spanDays: 5,
    actions: ["Reduce/stop irrigation to aid even ripening", "Drain the field ahead of harvest"],
  },
  {
    key: "harvest",
    title: "Harvest",
    category: "harvest",
    atFraction: 1,
    spanDays: 7,
    actions: ["Harvest at physiological maturity", "Dry and store properly / arrange sale"],
  },
];

export function generateSeasonPlan(
  crop: CropRecord,
  startDate: Date,
  weather?: WeatherReport,
): SeasonPlan {
  const duration = crop.durationDays;
  const stages: PlanStage[] = TEMPLATE.map((t) => {
    const offsetDays = Math.round(t.atFraction * duration);
    const start = addDays(startDate, offsetDays);
    const end = addDays(start, t.spanDays);
    return {
      key: t.key,
      title: t.title,
      category: t.category,
      startDate: iso(start),
      endDate: iso(end),
      offsetDays,
      durationDays: t.spanDays,
      actions: [...t.actions],
      weatherNote: weatherNoteFor(t, start, end, weather),
    };
  });

  const harvest = stages.find((s) => s.key === "harvest")!;
  return {
    crop: crop.name,
    startDate: iso(startDate),
    harvestDate: harvest.startDate,
    durationDays: duration,
    stages,
  };
}

function weatherNoteFor(
  t: StageTemplate,
  start: Date,
  end: Date,
  weather?: WeatherReport,
): string | undefined {
  if (!weather) return undefined;
  const window = weather.daily.filter((d) => {
    const dt = new Date(d.date);
    return dt >= addDays(start, -1) && dt <= addDays(end, 1);
  });
  if (window.length === 0) return undefined; // beyond the forecast horizon
  const heavy = window.filter((d) => d.rainMm >= 20);
  const rainSum = round1(window.reduce((s, d) => s + d.rainMm, 0));

  if (t.category === "fertilizer" && heavy.length > 0) {
    return `⚠ Heavy rain (${heavy[0].rainMm} mm on ${heavy[0].date}) around this window — delay nitrogen 2–4 days after the rain to cut runoff/leaching loss.`;
  }
  if (t.category === "irrigation" && rainSum >= 25) {
    return `Rain (~${rainSum} mm forecast) may cover this irrigation — skip if the field holds moisture.`;
  }
  if (t.category === "harvest" && heavy.length > 0) {
    return `⚠ Heavy rain forecast near harvest — bring harvest forward if the crop is mature to avoid lodging/grain loss.`;
  }
  if (t.category === "pest-check" && rainSum >= 30) {
    return `Warm + wet spell (~${rainSum} mm) raises fungal disease pressure — scout closely for blight/blast.`;
  }
  return undefined;
}

function addDays(d: Date, days: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + days);
  return r;
}
function iso(d: Date): string {
  return d.toISOString().slice(0, 10);
}
function round1(n: number): number {
  return Math.round((n + Number.EPSILON) * 10) / 10;
}
