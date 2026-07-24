import type { CropRecord, MarketIntel, MarketPricePoint } from "@/lib/types";

// ─────────────────────────────────────────────────────────────────────────────
// Market price intelligence (Tier 2).
// Builds a DETERMINISTIC historical price series (seeded from the crop id so the
// demo is reproducible), derives the 30-day trend, projects forward, and gives a
// sell-now / store / wait recommendation with reasoning. Historical series is
// MOCK (labelled as such in the README); the recommendation logic is real.
// ─────────────────────────────────────────────────────────────────────────────

// Crops that store poorly bias toward selling sooner.
const PERISHABLE = new Set(["potato", "chili"]);

function seeded(seedStr: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getMarketIntel(crop: CropRecord, months = 6): MarketIntel {
  const rand = seeded(crop.id);
  const current = crop.farmgatePriceBdtPerMaund;

  // Walk backwards from current price to build the history, then reverse.
  const points: MarketPricePoint[] = [];
  let price = current;
  const now = new Date();
  // seasonal + drift + noise
  const drift = (rand() - 0.45) * 0.03; // slight up/down bias
  for (let m = 0; m < months; m++) {
    const date = new Date(now);
    date.setMonth(date.getMonth() - m);
    points.push({ date: date.toISOString().slice(0, 10), priceBdtPerMaund: Math.round(price) });
    const seasonal = Math.sin((date.getMonth() / 12) * Math.PI * 2) * 0.04;
    const noise = (rand() - 0.5) * 0.05;
    price = price / (1 + drift + seasonal + noise);
  }
  const history = points.reverse();

  const price30dAgo = history.length >= 2 ? history[history.length - 2].priceBdtPerMaund : current;
  const trendPct30d = round1(((current - price30dAgo) / price30dAgo) * 100);

  // Project 30 days forward using the observed short-term trend, damped.
  const projectedPriceIn30dBdtPerMaund = Math.round(current * (1 + (trendPct30d / 100) * 0.6));

  const perishable = PERISHABLE.has(crop.id);
  let recommendation: MarketIntel["recommendation"];
  let reasoning: string;

  if (trendPct30d <= -3) {
    recommendation = "sell-now";
    reasoning = `Price is falling (${trendPct30d}% over 30 days). Selling now avoids further erosion; storing risks a lower floor.`;
  } else if (trendPct30d >= 4 && !perishable) {
    recommendation = "wait";
    reasoning = `Price is rising (${trendPct30d}% over 30 days) and ${crop.name} stores well — waiting 3–4 weeks could add ~৳${
      projectedPriceIn30dBdtPerMaund - current
    }/maund, net of storage.`;
  } else if (trendPct30d >= 1 && !perishable) {
    recommendation = "store";
    reasoning = `Mild upward trend (${trendPct30d}%). ${crop.name} is storable, so holding part of the harvest for a better window is reasonable while selling enough to cover immediate cash needs.`;
  } else {
    recommendation = "sell-now";
    reasoning = perishable
      ? `${crop.name} is perishable and the price is flat (${trendPct30d}%). Storage/spoilage cost outweighs the small expected gain — sell soon after harvest.`
      : `Price is broadly flat (${trendPct30d}%). Sell to lock in cash unless you have cheap storage and a clear demand window.`;
  }

  return {
    crop: crop.name,
    currentPriceBdtPerMaund: current,
    history,
    trendPct30d,
    recommendation,
    reasoning,
    projectedPriceIn30dBdtPerMaund,
  };
}

function round1(n: number): number {
  return Math.round((n + Number.EPSILON) * 10) / 10;
}
