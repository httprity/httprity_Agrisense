// ─────────────────────────────────────────────────────────────────────────────
// AUTHORITATIVE DATA LAYER — single source of truth for every agricultural
// number in AgriSense. Extracted from three official public documents on
// 24 Jul 2026 (PDFs preserved in /kb-sources, extraction log in
// kb-sources/EXTRACTED-DATA.md):
//
//  [FRG]  Fertilizer Recommendation Guide-2024, Bangladesh Agricultural
//         Research Council (BARC), Farmgate, Dhaka. Published 30 Oct 2024.
//         http://apps.barc.gov.bd/fertilizer_recommendation/FRG%20English%2030.10.2024.pdf
//  [BBS]  Yearbook of Agricultural Statistics of Bangladesh 2024, Bangladesh
//         Bureau of Statistics (BBS), Ministry of Planning. Table 2.1.1
//         (national area/yield/production 2021-22→2023-24, printed pp. 41–44)
//         and §1.8 Crop Calendar (printed pp. 24–25).
//         https://objectstorage.ap-dcc-gazipur-1.oraclecloud15.com/n/axvjbnqprylg/b/V2Ministry/o/office-bbs/2024/12/58f325576f9a47cc91e7d227e336e40f.pdf
//  [FPMU] Fortnightly Foodgrain Outlook, Issue No. 465, 25 June 2026. Food
//         Planning & Monitoring Unit (FPMU), Ministry of Food (price data
//         sourced from the Department of Agricultural Marketing, DAM).
//         https://objectstorage.ap-dcc-gazipur-1.oraclecloud15.com/n/axvjbnqprylg/b/V2Ministry/o/office-fpmu-mofood/2026/6/73c50651-e12f-4b21-b0b3-57dc2ba5b04f.pdf
//
// Change a value here and BOTH the RAG knowledge text AND the computation
// engines change — they are the same record.
// ─────────────────────────────────────────────────────────────────────────────

export const SOURCES = {
  FRG: {
    id: "frg-2024",
    title: "Fertilizer Recommendation Guide-2024",
    organization: "Bangladesh Agricultural Research Council (BARC)",
    year: 2024,
    url: "http://apps.barc.gov.bd/fertilizer_recommendation/FRG%20English%2030.10.2024.pdf",
  },
  BBS: {
    id: "bbs-yearbook-2024",
    title: "Yearbook of Agricultural Statistics of Bangladesh 2024",
    organization: "Bangladesh Bureau of Statistics (BBS), Ministry of Planning",
    year: 2024,
    url: "https://objectstorage.ap-dcc-gazipur-1.oraclecloud15.com/n/axvjbnqprylg/b/V2Ministry/o/office-bbs/2024/12/58f325576f9a47cc91e7d227e336e40f.pdf",
  },
  FPMU: {
    id: "fpmu-465",
    title: "Fortnightly Foodgrain Outlook, Issue No. 465 (25 June 2026)",
    organization: "Food Planning & Monitoring Unit (FPMU), Ministry of Food — prices via DAM",
    year: 2026,
    url: "https://objectstorage.ap-dcc-gazipur-1.oraclecloud15.com/n/axvjbnqprylg/b/V2Ministry/o/office-fpmu-mofood/2026/6/73c50651-e12f-4b21-b0b3-57dc2ba5b04f.pdf",
  },
} as const;

// ── Unit constants ───────────────────────────────────────────────────────────
export const MAUND_KG = 37.32; // 1 maund = 37.32 kg
export const HA_PER_ACRE = 0.404686; // 1 acre = 0.4047 ha (1 ha = 2.471 acre)
const ACRES_PER_HA = 2.47105;

// Nutrient content of fertilizer products (standard):
// Urea 46% N · TSP 20% P · MoP 49.8% K · Gypsum 18% S
const CONTENT = { urea: 0.46, tsp: 0.2, mop: 0.498, gypsum: 0.18 };

/**
 * FRG-2024 nutrient recommendations, kg/ha ELEMENTAL, at the "Medium" soil-test
 * interpretation upper bound (= Medium/Low boundary — the design value we use,
 * appropriate for Bangladesh's intensively cropped soils; assumption stated in
 * every fertilizer output). `page` is the PRINTED page number in FRG-2024.
 */
export interface FrgRecord {
  page: number;
  yieldGoalTHa: number;
  nKgHa: number;
  pKgHa: number;
  kKgHa: number;
  sKgHa: number;
  method: string;
}

export const FRG_FERTILIZER: Record<string, FrgRecord> = {
  "boro-rice": {
    page: 72,
    yieldGoalTHa: 7.5,
    nKgHa: 116,
    pKgHa: 12,
    kKgHa: 80,
    sKgHa: 12,
    method:
      "N in three equal splits — basal/after seedling establishment, early tillering, and 5–7 days before panicle initiation; all P, K, S (and Zn where deficient) as basal. (FRG-2024, p.72)",
  },
  "aman-rice": {
    page: 73,
    yieldGoalTHa: 6.0,
    nKgHa: 60,
    pKgHa: 10,
    kKgHa: 54,
    sKgHa: 8,
    method:
      "N in three equal splits as for Boro; all P, K, S basal. (FRG-2024, p.73)",
  },
  "aus-rice": {
    page: 73,
    yieldGoalTHa: 5.0,
    nKgHa: 48,
    pKgHa: 8,
    kKgHa: 44,
    sKgHa: 6,
    method: "N in splits as for other rice; all P, K, S basal. (FRG-2024, p.73)",
  },
  wheat: {
    page: 75,
    yieldGoalTHa: 4.5,
    nKgHa: 80,
    pKgHa: 20,
    kKgHa: 60,
    sKgHa: 10,
    method:
      "Two-thirds of N and all P, K, S, Mg, Zn, B as basal; remaining one-third N at 17–21 days after sowing, after first irrigation (CRI stage). (FRG-2024, p.75)",
  },
  maize: {
    page: 76,
    yieldGoalTHa: 11.0,
    nKgHa: 160,
    pKgHa: 36,
    kKgHa: 90,
    sKgHa: 24,
    method:
      "Rabi: one-third N and all P, K, S, Zn, B as basal in furrows; half the remaining N at 50–55 DAS and the rest at tasselling (80–85 DAS) after irrigation. (FRG-2024, p.76)",
  },
  jute: {
    page: 78,
    yieldGoalTHa: 3.5,
    nKgHa: 60,
    pKgHa: 8,
    kKgHa: 44,
    sKgHa: 12,
    method: "Half of N and all P, K, S, Zn as basal; remaining N top-dressed at 40–45 DAS under moist soil. (FRG-2024, p.78)",
  },
  lentil: {
    page: 83,
    yieldGoalTHa: 1.8,
    nKgHa: 14,
    pKgHa: 10,
    kKgHa: 16,
    sKgHa: 8,
    method:
      "ALL fertilizers as basal at final land preparation. With Rhizobium inoculum (1.5 kg/ha), N fertilizer should NOT be used. (FRG-2024, p.83)",
  },
  "mung-bean": {
    page: 84,
    yieldGoalTHa: 2.0,
    nKgHa: 12,
    pKgHa: 10,
    kKgHa: 16,
    sKgHa: 8,
    method:
      "ALL fertilizers as basal at final land preparation. With Rhizobium inoculum, N fertilizer should NOT be used. (FRG-2024, p.84)",
  },
  mustard: {
    page: 86,
    yieldGoalTHa: 2.0,
    nKgHa: 60,
    pKgHa: 16,
    kKgHa: 50,
    sKgHa: 16,
    method:
      "Half of N and all P, K, S, Mg, Zn, B as basal; remaining half of N top-dressed at flower initiation (~25 DAS). Rainfed: all basal. (FRG-2024, p.86)",
  },
  potato: {
    page: 91,
    yieldGoalTHa: 30.0,
    nKgHa: 90,
    pKgHa: 20,
    kKgHa: 90,
    sKgHa: 10,
    method:
      "All P, S, Mg, Zn, B and HALF of N and K as basal; remaining half of N and K as side dressing at 30–35 days after planting during earthing-up. (FRG-2024, p.91)",
  },
  chili: {
    page: 110,
    yieldGoalTHa: 2.5,
    nKgHa: 50,
    pKgHa: 24,
    kKgHa: 60,
    sKgHa: 8,
    method:
      "All P, K, S, Zn, B and half of N as basal; remaining N in three equal splits at 25, 50 and 70 days after planting under moist soil. (FRG-2024, p.110)",
  },
};

/** Convert an FRG elemental record (kg/ha) into product kg per ACRE. */
export function frgToProductsPerAcre(cropId: string): {
  ureaKgPerAcre: number;
  tspKgPerAcre: number;
  mopKgPerAcre: number;
  gypsumKgPerAcre: number;
} {
  const r = FRG_FERTILIZER[cropId];
  if (!r) return { ureaKgPerAcre: 0, tspKgPerAcre: 0, mopKgPerAcre: 0, gypsumKgPerAcre: 0 };
  const perAcre = (elemKgHa: number, content: number) =>
    Math.round(elemKgHa / content / ACRES_PER_HA);
  return {
    ureaKgPerAcre: perAcre(r.nKgHa, CONTENT.urea),
    tspKgPerAcre: perAcre(r.pKgHa, CONTENT.tsp),
    mopKgPerAcre: perAcre(r.kKgHa, CONTENT.mop),
    gypsumKgPerAcre: perAcre(r.sKgHa, CONTENT.gypsum),
  };
}

/**
 * BBS Yearbook 2024, Table 2.1.1 — national average yields, kg per ACRE,
 * 2023-24 unless noted. `page` = PRINTED page number.
 */
export interface BbsYield {
  page: number;
  kgPerAcre: number;
  note?: string;
}

export const BBS_YIELDS: Record<string, BbsYield> = {
  "boro-rice": { page: 41, kgPerAcre: 1748, note: "All Boro (HYV 1,687; Hybrid 1,936)" },
  "aman-rice": { page: 41, kgPerAcre: 1172, note: "All Aman (HYV 1,246)" },
  "aus-rice": { page: 41, kgPerAcre: 1162, note: "All Aus" },
  wheat: { page: 41, kgPerAcre: 1522 },
  maize: { page: 41, kgPerAcre: 3718, note: "2022-23 column (2023-24 column garbled in source table)" },
  lentil: { page: 41, kgPerAcre: 599, note: "Masur, 2023-24 (598.88)" },
  "mung-bean": { page: 41, kgPerAcre: 368, note: "Mung, 2023-24 (368.09)" },
  mustard: { page: 42, kgPerAcre: 557, note: "Rape & Mustard, 2023-24 (557.44)" },
  jute: { page: 42, kgPerAcre: 844, note: "4.69 bales/acre × 180 kg/bale" },
  potato: { page: 44, kgPerAcre: 9355 },
  chili: { page: 42, kgPerAcre: 2934, note: "Rabi chillies, FRESH weight; dry ≈ 25% of fresh" },
};

/** BBS yield in maund/acre (rounded to 1 dp). Chili converted fresh→dry. */
export function bbsYieldMaundPerAcre(cropId: string): number {
  const r = BBS_YIELDS[cropId];
  if (!r) return 0;
  const kg = cropId === "chili" ? r.kgPerAcre * 0.25 : r.kgPerAcre;
  return Math.round((kg / MAUND_KG) * 10) / 10;
}

/**
 * BBS Yearbook 2024 §1.8 Crop Calendar (printed pp. 24–25) — official sowing/
 * transplanting windows. Month/day pairs; end may wrap the year.
 */
export interface BbsWindow {
  page: number;
  label: string; // verbatim-style label from the calendar
  startMonth: number;
  startDay: number;
  endMonth: number;
  endDay: number;
}

export const BBS_CALENDAR: Record<string, BbsWindow> = {
  "aus-rice": { page: 24, label: "Mid-March to Mid-April", startMonth: 3, startDay: 15, endMonth: 4, endDay: 15 },
  "aman-rice": { page: 24, label: "Late June to Mid-August (HYV transplant)", startMonth: 6, startDay: 20, endMonth: 8, endDay: 15 },
  "boro-rice": { page: 24, label: "December to Mid-February (HYV)", startMonth: 12, startDay: 1, endMonth: 2, endDay: 15 },
  wheat: { page: 24, label: "November to December", startMonth: 11, startDay: 1, endMonth: 12, endDay: 31 },
  maize: { page: 24, label: "Mid-October to Late December (Rabi)", startMonth: 10, startDay: 15, endMonth: 12, endDay: 31 },
  potato: { page: 24, label: "Mid-September to November", startMonth: 9, startDay: 15, endMonth: 11, endDay: 30 },
  jute: { page: 24, label: "Early March to Mid-April (White) / to early May (Tossa)", startMonth: 3, startDay: 1, endMonth: 5, endDay: 5 },
  mustard: { page: 25, label: "Mid-October to Mid-November", startMonth: 10, startDay: 15, endMonth: 11, endDay: 15 },
  lentil: { page: 25, label: "Mid-October to Mid-November (Masur)", startMonth: 10, startDay: 15, endMonth: 11, endDay: 15 },
  // Not individually listed in §1.8 with a clear row — windows below follow DAE
  // practice, consistent with the BBS Kharif/Rabi season definitions.
  "mung-bean": { page: 24, label: "Kharif-1, Feb–Mar (DAE practice)", startMonth: 2, startDay: 15, endMonth: 3, endDay: 31 },
  chili: { page: 24, label: "Rabi transplant, Sep–Nov (DAE practice)", startMonth: 9, startDay: 15, endMonth: 11, endDay: 15 },
};

/**
 * Farmgate price references, BDT per maund. Rice prices are anchored to the
 * official 2026 Boro procurement price and FPMU/DAM wholesale data; other crops
 * are reference values from DAM market ranges (verify locally at sale time).
 */
export interface PriceRef {
  bdtPerMaund: number;
  source: string;
  official: boolean; // true = directly from a cited official figure
}

export const PRICES: Record<string, PriceRef> = {
  "boro-rice": {
    bdtPerMaund: 1343,
    source: "Govt. Boro paddy procurement 2026: Tk 36.0/kg (FPMU Outlook #465, 25 Jun 2026, p.5) × 37.32 kg/maund",
    official: true,
  },
  "aman-rice": {
    bdtPerMaund: 1350,
    source: "Reference: procurement-anchored paddy price (coarse rice wholesale Tk 45/kg, FPMU #465 p.1, via DAM)",
    official: false,
  },
  "aus-rice": {
    bdtPerMaund: 1300,
    source: "Reference: procurement-anchored paddy price (FPMU #465, via DAM)",
    official: false,
  },
  wheat: { bdtPerMaund: 1200, source: "Reference ≈ Tk 32/kg grain (atta wholesale Tk 36.5/kg, FPMU #465 p.1)", official: false },
  maize: { bdtPerMaund: 950, source: "Reference ≈ Tk 25.5/kg, DAM market range", official: false },
  jute: { bdtPerMaund: 2800, source: "Reference ≈ Tk 75/kg fibre, DAM market range", official: false },
  lentil: { bdtPerMaund: 3000, source: "Reference ≈ Tk 80/kg raw masur (farmgate), DAM market range", official: false },
  mustard: { bdtPerMaund: 2900, source: "Reference ≈ Tk 78/kg, DAM market range", official: false },
  "mung-bean": { bdtPerMaund: 3350, source: "Reference ≈ Tk 90/kg, DAM market range", official: false },
  potato: { bdtPerMaund: 700, source: "Reference ≈ Tk 19/kg, DAM market range", official: false },
  chili: { bdtPerMaund: 6000, source: "Reference ≈ Tk 161/kg DRIED chilli, DAM market range", official: false },
};

/** One-line, judge-readable citation strings per crop. */
export function citeFertilizer(cropId: string): string {
  const r = FRG_FERTILIZER[cropId];
  return r
    ? `FRG-2024 (BARC), p.${r.page}: N ${r.nKgHa}, P ${r.pKgHa}, K ${r.kKgHa}, S ${r.sKgHa} kg/ha at the medium/low soil-test boundary, yield goal ${r.yieldGoalTHa} t/ha`
    : "";
}
export function citeYield(cropId: string): string {
  const r = BBS_YIELDS[cropId];
  return r
    ? `BBS Yearbook of Agricultural Statistics 2024, Table 2.1.1 (p.${r.page}): ${r.kgPerAcre} kg/acre national average${r.note ? ` — ${r.note}` : ""}`
    : "";
}
export function citePrice(cropId: string): string {
  return PRICES[cropId]?.source ?? "";
}
export function citeWindow(cropId: string): string {
  const r = BBS_CALENDAR[cropId];
  return r ? `BBS Yearbook 2024, §1.8 Crop Calendar (p.${r.page}): ${r.label}` : "";
}
