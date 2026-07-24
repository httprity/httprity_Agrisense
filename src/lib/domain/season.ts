import type { Season } from "@/lib/types";
import { BBS_CALENDAR } from "@/data/authoritative";

// ─────────────────────────────────────────────────────────────────────────────
// Season timing & climatology.
// Sowing is modelled as a WINDOW (start–end), not a single day:
//   • If today falls inside the crop's window, sowing starts today.
//   • If the window is still ahead, sowing starts when the window opens.
//   • If the window has passed, sowing rolls to next year's window.
// All dates are constructed at UTC midnight (date-only) so formatting through
// toISOString() never shifts a day in the Dhaka (+6) timezone.
// ─────────────────────────────────────────────────────────────────────────────

export const FORECAST_HORIZON_DAYS = 14;

export interface SowingWindow {
  startMonth: number; // 1–12
  startDay: number;
  endMonth: number; // may wrap past December (e.g. Boro: Dec → Jan)
  endDay: number;
}

// Sowing/transplanting windows from the official BBS Yearbook of Agricultural
// Statistics 2024, §1.8 Crop Calendar (printed pp. 24–25) — see
// src/data/authoritative.ts for the cited records. Editing a window there
// changes the planner here.
const CROP_WINDOWS: Record<string, SowingWindow> = Object.fromEntries(
  Object.entries(BBS_CALENDAR).map(([id, w]) => [
    id,
    { startMonth: w.startMonth, startDay: w.startDay, endMonth: w.endMonth, endDay: w.endDay },
  ]),
);

// Representative window per season (used when a crop id isn't mapped).
const SEASON_WINDOWS: Record<Season, SowingWindow> = {
  "Rabi (winter / dry)": { startMonth: 10, startDay: 15, endMonth: 12, endDay: 15 },
  "Kharif-1 (Aus / pre-monsoon)": { startMonth: 3, startDay: 1, endMonth: 4, endDay: 30 },
  "Kharif-2 (Aman / monsoon)": { startMonth: 6, startDay: 15, endMonth: 8, endDay: 15 },
};

// ── Date-only UTC helpers ────────────────────────────────────────────────────
export function utcDate(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day));
}

/** Pin a Date to the farmer's wall-clock date at UTC midnight (no tz drift). */
export function toUtcDateOnly(d: Date): Date {
  return utcDate(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

function windowDates(w: SowingWindow, year: number): { start: Date; end: Date } {
  const start = utcDate(year, w.startMonth, w.startDay);
  const wraps =
    w.endMonth < w.startMonth || (w.endMonth === w.startMonth && w.endDay < w.startDay);
  const end = utcDate(wraps ? year + 1 : year, w.endMonth, w.endDay);
  return { start, end };
}

/** Next sowing date for a window: today if inside it, else the next opening. */
export function nextSowingDateFromWindow(w: SowingWindow, from: Date): Date {
  const f = toUtcDateOnly(from);
  const y = f.getUTCFullYear();
  // Consider the window instance from last year (it may wrap into this year),
  // this year, and next year; pick the first one not already over.
  for (const year of [y - 1, y, y + 1]) {
    const { start, end } = windowDates(w, year);
    if (f.getTime() > end.getTime()) continue; // window already closed
    return f.getTime() >= start.getTime() ? f : start;
  }
  return windowDates(w, y + 1).start; // defensive fallback
}

/** The sowing window definition for a crop (or its season fallback). */
export function sowingWindowFor(cropId: string, season?: Season): SowingWindow | undefined {
  return CROP_WINDOWS[cropId] ?? (season ? SEASON_WINDOWS[season] : undefined);
}

/** The next real sowing date for a crop (defaults to today's clock). */
export function nextSowingDate(cropId: string, season?: Season, from = new Date()): Date {
  const w = sowingWindowFor(cropId, season);
  if (!w) return toUtcDateOnly(from);
  return nextSowingDateFromWindow(w, from);
}

/** Representative sowing date for a whole season (used by the recommender). */
export function seasonSowingDate(season: Season, from = new Date()): Date {
  return nextSowingDateFromWindow(SEASON_WINDOWS[season], from);
}

export function withinForecastHorizon(date: Date, from = new Date(), days = FORECAST_HORIZON_DAYS): boolean {
  const diff = (date.getTime() - from.getTime()) / (24 * 3600 * 1000);
  return diff >= -1 && diff <= days;
}

/** Human-readable window label, e.g. "1 Nov – 10 Dec" (for explainability). */
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function windowLabel(cropId: string, season?: Season): string | undefined {
  const w = sowingWindowFor(cropId, season);
  if (!w) return undefined;
  return `${w.startDay} ${MONTHS[w.startMonth - 1]} – ${w.endDay} ${MONTHS[w.endMonth - 1]}`;
}

// ── Seasonal climate norms (labelled as norms, not forecast) ─────────────────
export interface SeasonClimate {
  avgTMaxC: number;
  avgTMinC: number;
  weeklyRainMm: number;
  label: string;
}

const SEASON_CLIMATE: Record<Season, SeasonClimate> = {
  "Rabi (winter / dry)": { avgTMaxC: 26, avgTMinC: 13, weeklyRainMm: 5, label: "cool, dry winter norms" },
  "Kharif-1 (Aus / pre-monsoon)": { avgTMaxC: 34, avgTMinC: 24, weeklyRainMm: 35, label: "hot pre-monsoon norms" },
  "Kharif-2 (Aman / monsoon)": { avgTMaxC: 32, avgTMinC: 26, weeklyRainMm: 70, label: "warm, wet monsoon norms" },
};

export function seasonClimate(season: Season): SeasonClimate {
  return SEASON_CLIMATE[season];
}
