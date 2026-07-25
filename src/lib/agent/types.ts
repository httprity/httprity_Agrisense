import type {
  FarmProfile,
  WeatherReport,
  TraceStep,
  CropRecommendation,
  SeasonPlan,
  FinancialProjection,
  FertilizerPlan,
  PestRisk,
} from "@/lib/types";

import type { Lang, PresentationMode } from "@/lib/presentation/modes";

export type { Lang, PresentationMode };

// Mutable per-request working context shared across tool calls.
export interface AgentContext {
  farmId: string;
  runId: string;
  lang: Lang;
  /** Presentation only — never affects which tools run or what they compute. */
  mode: PresentationMode;
  profile: FarmProfile;
  weather?: WeatherReport;
  recommendations?: CropRecommendation[];
  chosenCropId?: string;
  seasonPlan?: SeasonPlan;
  financials?: FinancialProjection;
  fertilizer?: FertilizerPlan;
  pests?: PestRisk[];
  artifacts: Record<string, unknown>;
  /** Sowing date pinned per crop, so the calendar and the fertilizer schedule
   *  can never be generated from two different start dates within one run. */
  startDates?: Record<string, string>;
  trace: TraceStep[];
  emit: (event: AgentEvent) => void;
  traceIndex: number;
}

export type AgentEvent =
  | { type: "trace"; step: TraceStep }
  | { type: "artifact"; key: string; value: unknown }
  | { type: "profile"; profile: FarmProfile; missingFields: string[] }
  | { type: "status"; message: string }
  | { type: "answer"; text: string }
  | { type: "error"; message: string }
  | { type: "done" };

export interface AgentInput {
  farmId: string;
  message: string;
  lang?: Lang;
  mode?: PresentationMode;
}
