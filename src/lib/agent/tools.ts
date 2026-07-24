import type { ToolDef } from "@/lib/llm/shared";
import type { AgentContext } from "./types";
import type { FarmProfile } from "@/lib/types";
import { REQUIRED_INTAKE_FIELDS } from "@/lib/types";
import { CROPS, findCrop } from "@/data/crops";
import { geocode, getForecast } from "@/lib/weather/openMeteo";
import { retrieve, retrieveCitations } from "@/lib/rag/retriever";
import { recommendCrops } from "@/lib/domain/cropRecommender";
import { nextSowingDate, toUtcDateOnly, windowLabel } from "@/lib/domain/season";
import { generateSeasonPlan } from "@/lib/domain/seasonPlanner";
import { computeFinancials } from "@/lib/domain/financials";
import { generateFertilizerPlan } from "@/lib/domain/fertilizer";
import { computePestRisks } from "@/lib/domain/pests";
import { simulateScenario } from "@/lib/domain/scenario";
import { getMarketIntel } from "@/lib/domain/market";
import { matchSuppliers } from "@/lib/domain/suppliers";
import { runCheckout } from "@/lib/bdapps/client";
import { upsertFarm } from "@/lib/memory/store";

const CROP_IDS = CROPS.map((c) => c.id);

export function missingFields(profile: FarmProfile): string[] {
  return REQUIRED_INTAKE_FIELDS.filter((f) => profile[f] == null).map(String);
}

function areaOf(ctx: AgentContext): number {
  return ctx.profile.farmSizeAcres ?? 1;
}

/**
 * Season start = the farmer's explicit date if given, otherwise the crop's real
 * next sowing window (NOT today). This is what keeps a Rabi plan in Nov–Feb
 * instead of sowing in July.
 */
function defaultStart(ctx: AgentContext, cropId: string, explicit?: string): Date {
  if (explicit) {
    const d = new Date(explicit);
    if (!isNaN(d.getTime())) return toUtcDateOnly(d);
  }
  return nextSowingDate(cropId, ctx.profile.targetSeason);
}

function resolveCropId(ctx: AgentContext, cropId?: string): string | undefined {
  if (cropId) {
    const c = findCrop(cropId);
    if (c) return c.id;
  }
  return ctx.chosenCropId ?? ctx.recommendations?.[0]?.crop.id;
}

// ── Tool declarations (provider-neutral; adapters translate per provider) ────
export const TOOLS: ToolDef[] = [
  {
    name: "update_farm_profile",
    description:
      "Record or update details the farmer gives about their farm. Call this whenever the farmer states any of: location, farm size, soil type, water availability, budget, target season, name, or previous crop. Returns the updated profile and which required fields are still missing.",
    parameters: {
      type: "object",
      properties: {
        farmerName: { type: "string", description: "Farmer's name if given" },
        location: { type: "string", description: "Place name, e.g. 'Bogura' or 'Rangpur, Bangladesh'" },
        farmSizeAcres: { type: "number", description: "Farm size in acres (convert bigha: 1 bigha ≈ 0.33 acre)" },
        soilType: {
          type: "string",
          enum: ["sandy", "sandy-loam", "loamy", "silt", "silt-loam", "clay-loam", "clay"],
          description: "Soil texture",
        },
        waterAvailability: {
          type: "string",
          enum: ["rainfed", "limited", "moderate", "abundant"],
          description: "Irrigation/water availability",
        },
        budgetBDT: { type: "number", description: "Total budget for the season in BDT" },
        targetSeason: {
          type: "string",
          enum: ["Kharif-1 (Aus / pre-monsoon)", "Kharif-2 (Aman / monsoon)", "Rabi (winter / dry)"],
          description: "Target growing season",
        },
        previousCrop: { type: "string", description: "Crop grown last season, if mentioned" },
      },
    },
  },
  {
    name: "get_weather",
    description:
      "Fetch the REAL live weather forecast (Open-Meteo) for a location. Call this before recommending crops or timing fertilizer/irrigation. Uses the farm's location if none is given. Returns current conditions and a 14-day daily forecast with an agronomic summary.",
    parameters: {
      type: "object",
      properties: {
        location: { type: "string", description: "Place name; defaults to the farm's saved location" },
      },
    },
  },
  {
    name: "search_knowledge_base",
    description:
      "Retrieve grounded agronomic facts from the AgriSense knowledge base (Bangladesh extension manuals, fertilizer guides, crop calendars, IPM notes). Call this to ground crop, fertilizer, season and pest advice in real references before answering. Returns the most relevant passages with their sources.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "What to look up, e.g. 'fertilizer split for boro rice' or 'late blight potato'" },
      },
      required: ["query"],
    },
  },
  {
    name: "recommend_crops",
    description:
      "Rank suitable crops for the current farm profile and live weather. Requires the profile (soil, season, water, budget) and ideally a prior get_weather call. Returns 3-4 ranked candidates with suitability score, water need, risk level, rough profit and the reasons behind each.",
    parameters: { type: "object", properties: {} },
  },
  {
    name: "create_season_plan",
    description:
      "Produce a dated season calendar from land preparation to harvest for a chosen crop, annotated with live-weather notes. Marks this crop as the farmer's choice.",
    parameters: {
      type: "object",
      properties: {
        cropId: { type: "string", enum: CROP_IDS, description: "Chosen crop id" },
        startDate: { type: "string", description: "Sowing date YYYY-MM-DD. OMIT this unless the farmer explicitly gave a specific sowing date — when omitted the system uses the crop's correct next sowing window for the season (do NOT pass today's date)." },
      },
    },
  },
  {
    name: "compute_financials",
    description:
      "Compute the itemized cost breakdown, expected yield, revenue, net profit, ROI and break-even for a crop on this farm's area. Fully inspectable math. Defaults area to the farm size.",
    parameters: {
      type: "object",
      properties: {
        cropId: { type: "string", enum: CROP_IDS, description: "Crop id" },
        areaAcres: { type: "number", description: "Area in acres (default: farm size)" },
      },
    },
  },
  {
    name: "fertilizer_schedule",
    description:
      "Generate a stage-by-stage fertilizer and irrigation schedule for a crop, with quantities, timing (days after sowing), organic alternatives, costs, and weather-aware nitrogen-timing adjustments.",
    parameters: {
      type: "object",
      properties: {
        cropId: { type: "string", enum: CROP_IDS, description: "Crop id" },
        startDate: { type: "string", description: "Sowing date YYYY-MM-DD. OMIT unless the farmer explicitly gave a sowing date — when omitted the system uses the crop's correct sowing window (do NOT pass today's date)." },
      },
    },
  },
  {
    name: "assess_pest_risk",
    description:
      "Predict likely pests and diseases for a crop given the live weather, with risk level, the conditions that trigger them, prevention (IPM) and treatment options, and estimated costs.",
    parameters: {
      type: "object",
      properties: { cropId: { type: "string", enum: CROP_IDS, description: "Crop id" } },
    },
  },
  {
    name: "simulate_scenario",
    description:
      "Answer a 'what if' by re-running the financial model with changed conditions and reporting the delta in real numbers. Provide any of the percentage changes.",
    parameters: {
      type: "object",
      properties: {
        cropId: { type: "string", enum: CROP_IDS, description: "Crop id (default: chosen crop)" },
        rainfallChangePct: { type: "number", description: "e.g. -30 for 'rainfall drops 30%'" },
        budgetChangePct: { type: "number", description: "e.g. -40 for 'budget cut 40%'" },
        priceChangePct: { type: "number", description: "e.g. 15 for 'price rises 15%'" },
        yieldChangePct: { type: "number", description: "e.g. -20 for a pest/flood yield shock" },
      },
    },
  },
  {
    name: "market_intel",
    description:
      "Get current + historical farmgate price trend for a crop and a sell-now / store / wait recommendation with reasoning.",
    parameters: {
      type: "object",
      properties: { cropId: { type: "string", enum: CROP_IDS, description: "Crop id" } },
    },
  },
  {
    name: "find_suppliers",
    description:
      "Match an input need (e.g. Urea, TSP, MOP, seed) to suppliers ranked by price, delivery time, distance and rating, and name the best value.",
    parameters: {
      type: "object",
      properties: {
        need: { type: "string", description: "Input needed, e.g. 'Urea' or 'seed'" },
        quantity: { type: "number", description: "Quantity needed" },
        unit: { type: "string", description: "Unit, default kg" },
      },
      required: ["need", "quantity"],
    },
  },
  {
    name: "bdapps_checkout",
    description:
      "Charge the farmer for input purchases through the bdapps CaaS payment gateway (sandbox). Runs the full flow: balance query → payment instruments → OTP request → OTP verify → direct debit, deducting the operator balance and returning a receipt. Use when the farmer wants to buy/pay for inputs.",
    parameters: {
      type: "object",
      properties: {
        items: {
          type: "array",
          description: "Items to purchase",
          items: {
            type: "object",
            properties: {
              name: { type: "string" },
              quantity: { type: "number" },
              unit: { type: "string" },
              unitPriceBdt: { type: "number" },
            },
          },
        },
        subscriberId: { type: "string", description: "MSISDN like tel:8801712345678 (default demo subscriber)" },
      },
      required: ["items"],
    },
  },
];

// ── Tool execution ───────────────────────────────────────────────────────────
export async function executeTool(
  name: string,
  args: Record<string, unknown>,
  ctx: AgentContext,
): Promise<unknown> {
  switch (name) {
    case "update_farm_profile": {
      const patch: Partial<FarmProfile> = {};
      if (args.farmerName) patch.farmerName = String(args.farmerName);
      if (args.farmSizeAcres != null) patch.farmSizeAcres = Number(args.farmSizeAcres);
      if (args.soilType) patch.soilType = args.soilType as FarmProfile["soilType"];
      if (args.waterAvailability) patch.waterAvailability = args.waterAvailability as FarmProfile["waterAvailability"];
      if (args.budgetBDT != null) patch.budgetBDT = Number(args.budgetBDT);
      if (args.previousCrop) patch.previousCrop = String(args.previousCrop);
      if (args.targetSeason) {
        // normalize the enum label to our canonical Season strings
        const s = String(args.targetSeason);
        patch.targetSeason = s.includes("Aus")
          ? "Kharif-1 (Aus / pre-monsoon)"
          : s.includes("Aman")
            ? "Kharif-2 (Aman / monsoon)"
            : "Rabi (winter / dry)";
      }
      if (args.location) {
        try {
          patch.location = await geocode(String(args.location));
        } catch {
          patch.location = { name: String(args.location), latitude: NaN, longitude: NaN };
        }
      }
      const rec = await upsertFarm(ctx.farmId, patch);
      ctx.profile = rec.profile;
      const missing = missingFields(ctx.profile);
      ctx.emit({ type: "profile", profile: ctx.profile, missingFields: missing });
      return { profile: ctx.profile, missingFields: missing };
    }

    case "get_weather": {
      const place = (args.location as string) || ctx.profile.location?.name;
      if (!place) return { error: "No location known yet. Ask the farmer where their farm is." };
      const loc =
        ctx.profile.location && ctx.profile.location.name === place && !isNaN(ctx.profile.location.latitude)
          ? ctx.profile.location
          : await geocode(place);
      const weather = await getForecast(loc, 14);
      ctx.weather = weather;
      pushArtifact(ctx, "weather", weather);
      return {
        location: `${loc.name}${loc.admin1 ? ", " + loc.admin1 : ""}, ${loc.country ?? ""}`,
        current: weather.current,
        next7days: weather.summary,
        dailyPreview: weather.daily.slice(0, 7),
      };
    }

    case "search_knowledge_base": {
      const q = String(args.query || "");
      const { hits, mode } = await retrieve(q, 4);
      const result = {
        mode,
        passages: hits.map((h) => ({
          source: h.chunk.source,
          publisher: h.chunk.publisher,
          year: h.chunk.year,
          url: h.chunk.url,
          title: h.chunk.title,
          text: h.chunk.text,
          score: Math.round(h.score * 100) / 100,
        })),
      };
      pushArtifact(ctx, "retrieval", { query: q, ...result });
      return result;
    }

    case "recommend_crops": {
      const recs = recommendCrops(ctx.profile, { weather: ctx.weather, limit: 4 });
      // Attach REAL retrieved citations (replaces the previously invented kb: ids).
      const cites = await retrieveCitations(
        `${ctx.profile.targetSeason ?? ""} ${ctx.profile.soilType ?? ""} crop selection suitability`,
        3,
      );
      recs.forEach((r) => (r.citations = cites));
      ctx.recommendations = recs;
      // One authoritative selected crop: keep an explicit farmer choice if it's
      // still a valid candidate, otherwise the deterministic top of the ranking.
      if (!ctx.chosenCropId || !recs.some((r) => r.crop.id === ctx.chosenCropId)) {
        ctx.chosenCropId = recs[0].crop.id;
      }
      pushArtifact(ctx, "selectedCropId", ctx.chosenCropId);
      pushArtifact(ctx, "recommendations", recs);
      return recs.map((r) => ({
        cropId: r.crop.id,
        crop: r.crop.name,
        suitability: `${r.suitabilityScore}/100 (${r.suitabilityLabel})`,
        waterNeed: r.crop.waterNeed,
        riskLevel: r.riskLevel,
        roughProfitBdtPerAcre: r.roughProfitBdtPerAcre,
        reasons: r.reasons,
        warnings: r.warnings,
      }));
    }

    case "create_season_plan": {
      const cropId = resolveCropId(ctx, args.cropId as string);
      const crop = cropId ? findCrop(cropId) : undefined;
      if (!crop) return { error: "Unknown crop. Provide a valid cropId or recommend crops first." };
      ctx.chosenCropId = crop.id;
      pushArtifact(ctx, "selectedCropId", crop.id);
      const plan = generateSeasonPlan(crop, defaultStart(ctx, crop.id, args.startDate as string), ctx.weather);
      plan.sowingWindow = windowLabel(crop.id, ctx.profile.targetSeason);
      ctx.seasonPlan = plan;
      pushArtifact(ctx, "seasonPlan", plan);
      return plan;
    }

    case "compute_financials": {
      const cropId = resolveCropId(ctx, args.cropId as string);
      const crop = cropId ? findCrop(cropId) : undefined;
      if (!crop) return { error: "Unknown crop. Provide a valid cropId." };
      const area = args.areaAcres != null ? Number(args.areaAcres) : areaOf(ctx);
      const fin = computeFinancials(crop, area, { budgetBdt: ctx.profile.budgetBDT });
      ctx.financials = fin;
      pushArtifact(ctx, "financials", fin);
      return fin;
    }

    case "fertilizer_schedule": {
      const cropId = resolveCropId(ctx, args.cropId as string);
      const crop = cropId ? findCrop(cropId) : undefined;
      if (!crop) return { error: "Unknown crop. Provide a valid cropId." };
      const plan = generateFertilizerPlan(
        crop,
        areaOf(ctx),
        defaultStart(ctx, crop.id, args.startDate as string),
        ctx.weather,
      );
      plan.citations = await retrieveCitations(`fertilizer recommendation split dose ${crop.name}`, 2);
      if (crop.sources?.fertilizer) {
        plan.citations.unshift({
          title: `Nutrient basis for ${crop.name}`,
          source: crop.sources.fertilizer,
          publisher: "Bangladesh Agricultural Research Council (BARC)",
          year: 2024,
          url: "http://apps.barc.gov.bd/fertilizer_recommendation/FRG%20English%2030.10.2024.pdf",
        });
      }
      ctx.fertilizer = plan;
      pushArtifact(ctx, "fertilizer", plan);
      return plan;
    }

    case "assess_pest_risk": {
      const cropId = resolveCropId(ctx, args.cropId as string);
      const crop = cropId ? findCrop(cropId) : undefined;
      if (!crop) return { error: "Unknown crop. Provide a valid cropId." };
      const risks = computePestRisks(crop, ctx.weather);
      const pestCites = await retrieveCitations(`${crop.name} pest disease integrated pest management`, 2);
      risks.forEach((r) => (r.citations = pestCites));
      ctx.pests = risks;
      pushArtifact(ctx, "pests", risks);
      return risks;
    }

    case "simulate_scenario": {
      const cropId = resolveCropId(ctx, args.cropId as string);
      const crop = cropId ? findCrop(cropId) : undefined;
      if (!crop) return { error: "Unknown crop. Provide a valid cropId or choose a crop first." };
      const result = simulateScenario(
        crop,
        areaOf(ctx),
        {
          rainfallChangePct: numOrU(args.rainfallChangePct),
          budgetChangePct: numOrU(args.budgetChangePct),
          priceChangePct: numOrU(args.priceChangePct),
          yieldChangePct: numOrU(args.yieldChangePct),
        },
        ctx.profile,
      );
      pushArtifact(ctx, "scenario", result);
      return result;
    }

    case "market_intel": {
      const cropId = resolveCropId(ctx, args.cropId as string);
      const crop = cropId ? findCrop(cropId) : undefined;
      if (!crop) return { error: "Unknown crop. Provide a valid cropId." };
      const intel = getMarketIntel(crop);
      pushArtifact(ctx, "market", intel);
      return intel;
    }

    case "find_suppliers": {
      const match = matchSuppliers(String(args.need), Number(args.quantity) || 1, (args.unit as string) || "kg");
      pushArtifact(ctx, "suppliers", match);
      return match;
    }

    case "bdapps_checkout": {
      const items = (args.items as any[])?.map((i) => ({
        name: String(i.name),
        quantity: Number(i.quantity),
        unit: String(i.unit || "unit"),
        unitPriceBdt: Number(i.unitPriceBdt),
      }));
      if (!items || items.length === 0) return { error: "No items to purchase." };
      const result = await runCheckout({ items, subscriberId: args.subscriberId as string });
      pushArtifact(ctx, "checkout", result);
      return result;
    }

    default:
      return { error: `Unknown tool: ${name}` };
  }
}

function pushArtifact(ctx: AgentContext, key: string, value: unknown) {
  ctx.artifacts[key] = value;
  ctx.emit({ type: "artifact", key, value });
  // NOTE: persistence happens ONCE at the end of the run (see orchestrator),
  // awaited and behind a mutex, so parallel tool calls can't clobber artifacts.
}

function numOrU(v: unknown): number | undefined {
  return v == null || v === "" ? undefined : Number(v);
}
