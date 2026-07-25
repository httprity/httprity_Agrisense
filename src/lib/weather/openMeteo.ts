import type { GeoLocation, WeatherReport, DailyWeather } from "@/lib/types";
import { readJson, writeJson } from "@/lib/util/dataStore";

// ─────────────────────────────────────────────────────────────────────────────
// Open-Meteo integration — a REAL external weather service, no API key required.
// This is the grounding source for every weather-dependent recommendation.
// Geocoding: https://open-meteo.com/en/docs/geocoding-api
// Forecast:  https://open-meteo.com/en/docs
// ─────────────────────────────────────────────────────────────────────────────

const GEO_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";

// Bangladesh renamed several districts in 2018; the geocoding DB still indexes
// the older English spellings. Map new → indexed spelling so farmers can type
// the current name.
const BD_ALIASES: Record<string, string> = {
  bogura: "Bogra",
  jashore: "Jessore",
  cumilla: "Comilla",
  chattogram: "Chittagong",
  barishal: "Barisal",
  "coxs bazar": "Cox's Bazar",
};

async function fetchOnce(url: string, timeoutMs: number): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "AgriSense-AI/1.0 (hackathon)" },
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`Weather service HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetch with ONE retry after a short backoff. A transient hiccup on venue wifi
 * (the single most likely demo-day failure) should not lose the forecast when a
 * second attempt would succeed.
 */
async function fetchJson(url: string, timeoutMs = 12000): Promise<any> {
  try {
    return await fetchOnce(url, timeoutMs);
  } catch {
    await new Promise((r) => setTimeout(r, 600));
    return await fetchOnce(url, timeoutMs);
  }
}

/**
 * Resolve a place name (e.g. "Bogura") to coordinates. AgriSense serves
 * Bangladesh, so when a place has a Bangladesh match we prefer it (this stops
 * "Bogura" resolving to a same-spelled town abroad). A non-BD place still
 * resolves to its top match.
 */
export async function geocode(place: string): Promise<GeoLocation> {
  const cleaned = place.replace(/,?\s*bangladesh\s*$/i, "").trim();
  const normalized = BD_ALIASES[cleaned.toLowerCase()] ?? cleaned;
  const url = `${GEO_URL}?name=${encodeURIComponent(normalized)}&count=5&language=en&format=json`;
  const data = await fetchJson(url);
  const results: any[] = data?.results ?? [];
  if (results.length === 0) {
    throw new Error(`Could not locate "${place}". Try a nearby town or district name.`);
  }
  const bd = results.find((r) => r.country_code === "BD");
  const first = bd ?? results[0];
  return {
    name: first.name,
    latitude: first.latitude,
    longitude: first.longitude,
    admin1: first.admin1,
    country: first.country,
  };
}

// ── Last-good forecast cache ─────────────────────────────────────────────────
// A real forecast fetched minutes ago is still real data. Caching the last good
// forecast per location means a mid-demo network drop degrades to "cached live
// forecast" (clearly labelled) instead of losing the grounding entirely. The
// cache lives under .data/, so it never ships and never touches git.
const WEATHER_CACHE = "weather-cache.json";
const cacheKey = (loc: GeoLocation) => `${loc.latitude.toFixed(2)},${loc.longitude.toFixed(2)}`;

async function cacheForecast(loc: GeoLocation, report: WeatherReport): Promise<void> {
  try {
    const store = await readJson<Record<string, WeatherReport>>(WEATHER_CACHE, {});
    store[cacheKey(loc)] = report;
    await writeJson(WEATHER_CACHE, store);
  } catch {
    /* caching is best-effort — never let it break a live fetch */
  }
}

async function readCachedForecast(loc: GeoLocation): Promise<WeatherReport | null> {
  try {
    const store = await readJson<Record<string, WeatherReport>>(WEATHER_CACHE, {});
    return store[cacheKey(loc)] ?? null;
  } catch {
    return null;
  }
}

/**
 * Fetch a real multi-day forecast, caching the result. If the live service is
 * unreachable AND a previous forecast for this location is cached, return that
 * (with its source relabelled so the agent discloses it is cached, never passing
 * it off as a fresh forecast). Only when there is no cache at all does this throw
 * — and the agent then falls back to seasonal norms with an explicit caveat.
 */
export async function getForecast(location: GeoLocation, days = 14): Promise<WeatherReport> {
  try {
    const report = await fetchForecast(location, days);
    await cacheForecast(location, report);
    return report;
  } catch (err) {
    const cached = await readCachedForecast(location);
    if (cached) {
      return {
        ...cached,
        source: `${cached.source} [CACHED — fetched ${cached.fetchedAt}; live service unreachable now]`,
      };
    }
    throw err;
  }
}

/** Live fetch + agronomic summary (no caching — see getForecast). */
async function fetchForecast(location: GeoLocation, days = 14): Promise<WeatherReport> {
  const params = new URLSearchParams({
    latitude: String(location.latitude),
    longitude: String(location.longitude),
    daily:
      "temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,relative_humidity_2m_mean",
    current: "temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m",
    timezone: "auto",
    forecast_days: String(days),
  });
  const data = await fetchJson(`${FORECAST_URL}?${params.toString()}`);

  const d = data.daily;
  const daily: DailyWeather[] = d.time.map((date: string, i: number) => ({
    date,
    tMaxC: round1(d.temperature_2m_max[i]),
    tMinC: round1(d.temperature_2m_min[i]),
    rainMm: round1(d.precipitation_sum[i] ?? 0),
    rainProbPct: Math.round(d.precipitation_probability_max?.[i] ?? 0),
    windKmh: round1((d.wind_speed_10m_max ?? d.windspeed_10m_max)?.[i] ?? 0),
    humidityPct: Math.round(d.relative_humidity_2m_mean?.[i] ?? 0),
  }));

  const next7 = daily.slice(0, 7);
  const totalRainMm7d = round1(next7.reduce((s, x) => s + x.rainMm, 0));
  const avgTMaxC = round1(avg(next7.map((x) => x.tMaxC)));
  const avgTMinC = round1(avg(next7.map((x) => x.tMinC)));
  const heavyRainDays = daily.filter((x) => x.rainMm >= 20).map((x) => x.date);

  // longest run of near-dry days (< 1mm) at the start of the window
  let dryStreakDays = 0;
  for (const day of daily) {
    if (day.rainMm < 1) dryStreakDays++;
    else break;
  }

  return {
    location,
    fetchedAt: new Date().toISOString(),
    source: "Open-Meteo (open-meteo.com) — live forecast API, no key",
    current: {
      temperatureC: round1(data.current?.temperature_2m ?? avgTMaxC),
      humidityPct: Math.round(data.current?.relative_humidity_2m ?? 0),
      rainMm: round1(data.current?.precipitation ?? 0),
      windKmh: round1(data.current?.wind_speed_10m ?? 0),
    },
    daily,
    summary: { totalRainMm7d, avgTMaxC, avgTMinC, heavyRainDays, dryStreakDays },
  };
}

/** Convenience: geocode a place string then fetch its forecast in one call. */
export async function getWeatherForPlace(place: string, days = 14): Promise<WeatherReport> {
  const loc = await geocode(place);
  return getForecast(loc, days);
}

function round1(n: number): number {
  return Math.round((n + Number.EPSILON) * 10) / 10;
}
function avg(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}
