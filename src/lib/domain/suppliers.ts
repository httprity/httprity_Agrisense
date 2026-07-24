import type { Supplier, SupplierMatch } from "@/lib/types";
import { SUPPLIERS } from "@/data/suppliers";

// ─────────────────────────────────────────────────────────────────────────────
// Marketplace / supplier comparison (Tier 2).
// Matches an input need to catalog suppliers, ranks them by a transparent
// weighted value score (price, delivery time, distance, rating), and names the
// best value with reasoning.
// ─────────────────────────────────────────────────────────────────────────────

export function matchSuppliers(need: string, quantity: number, unit = "kg"): SupplierMatch {
  const q = need.trim().toLowerCase();
  let options = SUPPLIERS.filter(
    (s) => s.product.toLowerCase() === q || s.product.toLowerCase().includes(q) || q.includes(s.product.toLowerCase().split(" ")[0]),
  );
  // Seed is generic in the catalog — fall back to the seed category for any seed-like need.
  if (options.length === 0 && (q.includes("seed") || q.includes("bij"))) {
    options = SUPPLIERS.filter((s) => s.category === "seed");
  }
  if (options.length === 0) {
    options = SUPPLIERS.filter((s) => s.category === "fertilizer");
  }

  const inStock = options.filter((s) => s.inStock);
  const pool = inStock.length ? inStock : options;

  const priced = pool.map((s) => ({ s, score: valueScore(s, pool) }));
  priced.sort((a, b) => b.score - a.score);
  const ranked = priced.map((p) => p.s);
  const bestValue = ranked[0];

  const bestTotal = Math.round(bestValue.pricePerUnitBdt * quantity);
  const reasoning =
    `${bestValue.name} is the best overall value for ${quantity} ${unit} of ${need}: ` +
    `৳${bestValue.pricePerUnitBdt}/${unit} (৳${bestTotal.toLocaleString()} total), ${bestValue.deliveryDays}-day delivery, ` +
    `${bestValue.distanceKm} km away, rated ${bestValue.rating}/5. Ranked on price, delivery speed, distance and rating.`;

  return { need, quantity, unit, options: ranked, bestValue, reasoning };
}

/** Transparent weighted score in 0..1 — higher is better. */
function valueScore(s: Supplier, pool: Supplier[]): number {
  const prices = pool.map((x) => x.pricePerUnitBdt);
  const deliveries = pool.map((x) => x.deliveryDays);
  const distances = pool.map((x) => x.distanceKm);

  const priceScore = 1 - norm(s.pricePerUnitBdt, prices); // cheaper is better
  const deliveryScore = 1 - norm(s.deliveryDays, deliveries); // faster is better
  const distanceScore = 1 - norm(s.distanceKm, distances); // closer is better
  const ratingScore = s.rating / 5;

  // Weights: price 45%, rating 25%, delivery 20%, distance 10%.
  return 0.45 * priceScore + 0.25 * ratingScore + 0.2 * deliveryScore + 0.1 * distanceScore;
}

function norm(v: number, arr: number[]): number {
  const min = Math.min(...arr);
  const max = Math.max(...arr);
  if (max === min) return 0;
  return (v - min) / (max - min);
}
