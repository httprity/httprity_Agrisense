import type { Supplier } from "@/lib/types";

// ─────────────────────────────────────────────────────────────────────────────
// Seeded/mock supplier catalog (Tier 2). Clearly labelled as MOCK in the README.
// Prices are per unit in BDT. Used by the marketplace matcher.
// ─────────────────────────────────────────────────────────────────────────────

export const SUPPLIERS: Supplier[] = [
  // Urea (per kg)
  { id: "s-urea-1", name: "BADC Depot, Bogura", product: "Urea", category: "fertilizer", pricePerUnitBdt: 27, unit: "kg", deliveryDays: 2, distanceKm: 6, rating: 4.6, inStock: true },
  { id: "s-urea-2", name: "Krishi Bazar Agro", product: "Urea", category: "fertilizer", pricePerUnitBdt: 26, unit: "kg", deliveryDays: 4, distanceKm: 18, rating: 4.2, inStock: true },
  { id: "s-urea-3", name: "Sonali Agri Inputs", product: "Urea", category: "fertilizer", pricePerUnitBdt: 29, unit: "kg", deliveryDays: 1, distanceKm: 3, rating: 4.8, inStock: true },
  // TSP
  { id: "s-tsp-1", name: "BADC Depot, Bogura", product: "TSP", category: "fertilizer", pricePerUnitBdt: 27, unit: "kg", deliveryDays: 2, distanceKm: 6, rating: 4.6, inStock: true },
  { id: "s-tsp-2", name: "Green Field Traders", product: "TSP", category: "fertilizer", pricePerUnitBdt: 25, unit: "kg", deliveryDays: 5, distanceKm: 22, rating: 4.0, inStock: true },
  { id: "s-tsp-3", name: "Sonali Agri Inputs", product: "TSP", category: "fertilizer", pricePerUnitBdt: 28, unit: "kg", deliveryDays: 1, distanceKm: 3, rating: 4.8, inStock: true },
  // MOP
  { id: "s-mop-1", name: "Krishi Bazar Agro", product: "MOP", category: "fertilizer", pricePerUnitBdt: 20, unit: "kg", deliveryDays: 4, distanceKm: 18, rating: 4.2, inStock: true },
  { id: "s-mop-2", name: "Sonali Agri Inputs", product: "MOP", category: "fertilizer", pricePerUnitBdt: 21, unit: "kg", deliveryDays: 1, distanceKm: 3, rating: 4.8, inStock: true },
  { id: "s-mop-3", name: "BADC Depot, Bogura", product: "MOP", category: "fertilizer", pricePerUnitBdt: 20, unit: "kg", deliveryDays: 3, distanceKm: 6, rating: 4.6, inStock: false },
  // Gypsum
  { id: "s-gyp-1", name: "Green Field Traders", product: "Gypsum", category: "fertilizer", pricePerUnitBdt: 15, unit: "kg", deliveryDays: 5, distanceKm: 22, rating: 4.0, inStock: true },
  { id: "s-gyp-2", name: "Sonali Agri Inputs", product: "Gypsum", category: "fertilizer", pricePerUnitBdt: 16, unit: "kg", deliveryDays: 1, distanceKm: 3, rating: 4.8, inStock: true },
  // Seed (per kg, generic — matched by fuzzy product name)
  { id: "s-seed-1", name: "BRRI Seed Center", product: "Certified Seed", category: "seed", pricePerUnitBdt: 55, unit: "kg", deliveryDays: 3, distanceKm: 12, rating: 4.7, inStock: true },
  { id: "s-seed-2", name: "Lal Teer Seed", product: "Certified Seed", category: "seed", pricePerUnitBdt: 62, unit: "kg", deliveryDays: 2, distanceKm: 9, rating: 4.5, inStock: true },
  { id: "s-seed-3", name: "Supreme Seed", product: "Certified Seed", category: "seed", pricePerUnitBdt: 58, unit: "kg", deliveryDays: 4, distanceKm: 20, rating: 4.3, inStock: true },
];
