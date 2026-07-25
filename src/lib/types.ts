// ─────────────────────────────────────────────────────────────────────────────
// AgriSense AI — shared domain types
// ─────────────────────────────────────────────────────────────────────────────

export type SoilType =
  | "sandy"
  | "sandy-loam"
  | "loamy"
  | "silt"
  | "silt-loam"
  | "clay-loam"
  | "clay";

export type WaterAvailability = "rainfed" | "limited" | "moderate" | "abundant";

export type Season =
  | "Kharif-1 (Aus / pre-monsoon)"
  | "Kharif-2 (Aman / monsoon)"
  | "Rabi (winter / dry)";

export interface GeoLocation {
  name: string;
  latitude: number;
  longitude: number;
  admin1?: string;
  country?: string;
}

/** The six required intake fields plus optional enrichers. */
export interface FarmProfile {
  id: string;
  farmerName?: string;
  location?: GeoLocation;
  farmSizeAcres?: number;
  soilType?: SoilType;
  waterAvailability?: WaterAvailability;
  budgetBDT?: number;
  targetSeason?: Season;
  previousCrop?: string;
  createdAt: string;
  updatedAt: string;
}

export const REQUIRED_INTAKE_FIELDS: (keyof FarmProfile)[] = [
  "location",
  "farmSizeAcres",
  "soilType",
  "waterAvailability",
  "budgetBDT",
  "targetSeason",
];

// ── Weather ──────────────────────────────────────────────────────────────────
export interface DailyWeather {
  date: string;
  tMaxC: number;
  tMinC: number;
  rainMm: number;
  rainProbPct: number;
  windKmh: number;
  humidityPct: number;
}

export interface WeatherReport {
  location: GeoLocation;
  fetchedAt: string;
  source: string;
  current: {
    temperatureC: number;
    humidityPct: number;
    rainMm: number;
    windKmh: number;
  };
  daily: DailyWeather[];
  summary: {
    totalRainMm7d: number;
    avgTMaxC: number;
    avgTMinC: number;
    heavyRainDays: string[]; // ISO dates with >=20mm
    dryStreakDays: number;
  };
}

// ── Crops ────────────────────────────────────────────────────────────────────
export type RiskLevel = "low" | "medium" | "high";

export interface CropRecord {
  id: string;
  name: string;
  localName?: string;
  category: string;
  seasons: Season[];
  soilFit: SoilType[];
  waterNeed: "low" | "medium" | "high";
  waterNeedMm: number; // total crop water requirement over season
  durationDays: number; // sowing to harvest
  optimalTempC: [number, number];
  expectedYieldMaundPerAcre: number; // 1 maund ≈ 37.32 kg
  farmgatePriceBdtPerMaund: number;
  // per-acre baseline input costs (BDT)
  costs: {
    seedBdtPerAcre: number;
    fertilizerBdtPerAcre: number;
    laborBdtPerAcre: number;
    irrigationBdtPerAcre: number;
    pesticideBdtPerAcre: number;
    landPrepBdtPerAcre: number;
    miscBdtPerAcre: number;
  };
  // fertilizer requirement, kg/acre of nutrient carriers
  fertilizer: {
    ureaKgPerAcre: number;
    tspKgPerAcre: number;
    mopKgPerAcre: number;
    gypsumKgPerAcre?: number;
  };
  commonPests: string[];
  commonDiseases: string[];
  notes?: string;
  /** Judge-readable citations for the numeric fields (document, page, value). */
  sources?: {
    yield: string;
    price: string;
    fertilizer: string;
    window?: string;
  };
}

export interface CropRecommendation {
  crop: CropRecord;
  suitabilityScore: number; // 0..100
  suitabilityLabel: "Excellent" | "Good" | "Fair" | "Marginal";
  riskLevel: RiskLevel;
  reasons: string[];
  warnings: string[];
  roughProfitBdtPerAcre: number;
  citations: Citation[];
}

// ── Season plan ──────────────────────────────────────────────────────────────
export interface PlanStage {
  key: string;
  title: string;
  startDate: string;
  endDate: string;
  offsetDays: number;
  durationDays: number;
  actions: string[];
  category:
    | "land-prep"
    | "sowing"
    | "fertilizer"
    | "irrigation"
    | "weeding"
    | "pest-check"
    | "harvest";
  weatherNote?: string;
}

export interface SeasonPlan {
  crop: string;
  startDate: string;
  harvestDate: string;
  durationDays: number;
  /** The crop's normal sowing window (e.g. "1 Nov – 10 Dec") for explainability. */
  sowingWindow?: string;
  stages: PlanStage[];
}

// ── Financials ───────────────────────────────────────────────────────────────
export interface CostLine {
  item: string;
  bdtPerAcre: number;
  totalBdt: number;
  note?: string;
}

export interface FinancialProjection {
  crop: string;
  areaAcres: number;
  costLines: CostLine[];
  totalCostBdt: number;
  expectedYieldMaund: number;
  farmgatePriceBdtPerMaund: number;
  grossRevenueBdt: number;
  netProfitBdt: number;
  roiPct: number;
  breakEvenYieldMaund: number;
  breakEvenPriceBdtPerMaund: number;
  profitPerAcreBdt: number;
  withinBudget: boolean;
  budgetBdt?: number;
  assumptions: string[];
  /** Sensitivity range shown beside the base case (only at baseline inputs). */
  range?: {
    conservative: { netProfitBdt: number; roiPct: number; label: string };
    optimistic: { netProfitBdt: number; roiPct: number; label: string };
  };
}

// ── Fertilizer & irrigation scheduler ────────────────────────────────────────
export interface FertilizerDose {
  stage: string;
  daysAfterSowing: number;
  targetDate: string;
  product: string;
  kgPerAcre: number;
  totalKg: number;
  organicAlternative: string;
  costBdt: number;
  reasoning: string;
  weatherAdjustment?: string;
}

export interface IrrigationEvent {
  stage: string;
  daysAfterSowing: number;
  targetDate: string;
  depthMm: number;
  reasoning: string;
  skipIfRain: boolean;
}

export interface FertilizerPlan {
  crop: string;
  doses: FertilizerDose[];
  irrigation: IrrigationEvent[];
  totalFertilizerCostBdt: number;
  /** Soil-specific management guidance (and, on light soils, why urea is split). */
  soilNote?: string;
  citations?: Citation[];
}

// ── Pest & disease risk ──────────────────────────────────────────────────────
export interface PestRisk {
  name: string;
  type: "pest" | "disease";
  riskLevel: RiskLevel;
  triggeredBy: string[];
  window: string;
  prevention: string[];
  treatment: string[];
  estimatedTreatmentCostBdtPerAcre: number;
  citations: Citation[];
}

// ── Proactive weather-triggered advice ───────────────────────────────────────
export interface WeatherAlert {
  severity: "info" | "warning" | "critical";
  title: string;
  detail: string;
  action: string;
  triggerDate?: string;
}

// ── Scenario simulation ──────────────────────────────────────────────────────
export interface ScenarioResult {
  label: string;
  changed: Record<string, string>;
  financials: FinancialProjection;
  deltaNetProfitBdt: number;
  deltaRoiPct: number;
  narrative: string;
}

// ── Market intelligence ──────────────────────────────────────────────────────
export interface MarketPricePoint {
  date: string;
  priceBdtPerMaund: number;
}

export interface MarketIntel {
  crop: string;
  currentPriceBdtPerMaund: number;
  history: MarketPricePoint[];
  trendPct30d: number;
  recommendation: "sell-now" | "store" | "wait";
  reasoning: string;
  projectedPriceIn30dBdtPerMaund: number;
}

// ── Suppliers / marketplace ──────────────────────────────────────────────────
export interface Supplier {
  id: string;
  name: string;
  product: string;
  category: string;
  pricePerUnitBdt: number;
  unit: string;
  deliveryDays: number;
  distanceKm: number;
  rating: number;
  inStock: boolean;
}

export interface SupplierMatch {
  need: string;
  quantity: number;
  unit: string;
  options: Supplier[];
  bestValue: Supplier;
  reasoning: string;
}

// ── RAG ──────────────────────────────────────────────────────────────────────
export interface Citation {
  title: string;
  source: string; // short label, e.g. "BARC FRG 2018"
  publisher?: string;
  year?: number;
  url?: string;
  snippet?: string;
}

export interface KbChunk {
  id: string;
  docId: string;
  title: string;
  source: string;
  publisher?: string;
  year?: number;
  url?: string;
  text: string;
  tokens: number;
}

export interface RetrievalHit {
  chunk: KbChunk;
  score: number;
  lexicalScore: number;
  semanticScore: number;
}

// ── Agent trace ──────────────────────────────────────────────────────────────
export interface TraceStep {
  id: string;
  index: number;
  type: "tool_call" | "tool_result" | "llm" | "error" | "info";
  tool?: string;
  label: string;
  params?: unknown;
  result?: unknown;
  startedAt: number;
  durationMs?: number;
  ok?: boolean;
}

// ── Chat ─────────────────────────────────────────────────────────────────────
export interface ChatMessage {
  role: "user" | "assistant" | "system";
  content: string;
}
