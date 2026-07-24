import type { CropRecord, SeasonPlan, PlanStage, WeatherReport } from "@/lib/types";
import { STAGE_TEMPLATES, phenologyType, type StageTemplate } from "./phenology";

// ─────────────────────────────────────────────────────────────────────────────
// Season planner — turns a crop + start date into a dated calendar of stages,
// scaled to the crop's real duration and annotated with live-weather notes.
// Stage templates are CROP-SPECIFIC (see phenology.ts): rice, maize, wheat,
// pulse, tuber, oilseed, fibre and spice each have their own growth stages.
// ─────────────────────────────────────────────────────────────────────────────

export function generateSeasonPlan(
  crop: CropRecord,
  startDate: Date,
  weather?: WeatherReport,
): SeasonPlan {
  const duration = crop.durationDays;
  const template = STAGE_TEMPLATES[phenologyType(crop)];
  const stages: PlanStage[] = template.map((t) => {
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
  // UTC arithmetic on date-only values so Dhaka (+6) formatting never
  // subtracts a day when serialised via toISOString().
  const r = new Date(d);
  r.setUTCDate(r.getUTCDate() + days);
  return r;
}
function iso(d: Date): string {
  return d.toISOString().slice(0, 10);
}
function round1(n: number): number {
  return Math.round((n + Number.EPSILON) * 10) / 10;
}
