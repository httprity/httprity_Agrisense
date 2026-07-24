import type { CropRecord, PestRisk, RiskLevel, WeatherReport } from "@/lib/types";

// ─────────────────────────────────────────────────────────────────────────────
// Pest & disease risk engine (Tier 1).
// Predicts the likely threats for a crop given the LIVE weather (warm+wet drives
// fungal disease; hot+dry drives sucking pests) and returns IPM-first prevention
// plus treatment options with an estimated per-acre cost.
// ─────────────────────────────────────────────────────────────────────────────

type Driver = "warm-wet" | "hot-dry" | "humid" | "any";

interface PestInfo {
  type: "pest" | "disease";
  driver: Driver;
  window: string;
  prevention: string[];
  treatment: string[];
  costPerAcre: number;
}

const KB: Record<string, PestInfo> = {
  // ── Rice pests ──
  "Yellow stem borer": {
    type: "pest",
    driver: "humid",
    window: "Tillering to booting",
    prevention: ["Use tolerant varieties", "Clip seedling tips before transplant", "Install pheromone traps + light traps"],
    treatment: ["Cartap hydrochloride or Chlorantraniliprole at dead-heart threshold (follow label)"],
    costPerAcre: 900,
  },
  "Brown planthopper": {
    type: "pest",
    driver: "warm-wet",
    window: "Late vegetative to grain fill",
    prevention: ["Avoid excess nitrogen", "Keep alleyways for airflow", "Drain the field periodically"],
    treatment: ["Pymetrozine or Imidacloprid directed at the base of hills (avoid pyrethroids — they flare BPH)"],
    costPerAcre: 1000,
  },
  "Rice leaffolder": {
    type: "pest",
    driver: "humid",
    window: "Vegetative",
    prevention: ["Balanced fertilization", "Conserve spiders/natural enemies"],
    treatment: ["Spot-spray Chlorantraniliprole only above threshold"],
    costPerAcre: 700,
  },
  "Gall midge": {
    type: "pest",
    driver: "warm-wet",
    window: "Early tillering",
    prevention: ["Early planting", "Resistant varieties", "Remove volunteer rice"],
    treatment: ["Carbofuran granules at threshold (follow local DAE advice)"],
    costPerAcre: 800,
  },
  "Rice bug": {
    type: "pest",
    driver: "any",
    window: "Flowering to milk stage",
    prevention: ["Community-wide synchronous planting", "Field sanitation"],
    treatment: ["Malathion at flowering only if bugs exceed threshold"],
    costPerAcre: 600,
  },
  "Rice hispa": {
    type: "pest",
    driver: "humid",
    window: "Vegetative",
    prevention: ["Avoid close spacing + excess N", "Sweep-net collection"],
    treatment: ["Clip and destroy affected leaf tips; spray only at high infestation"],
    costPerAcre: 600,
  },
  // ── General pests ──
  Aphids: {
    type: "pest",
    driver: "hot-dry",
    window: "Vegetative to flowering",
    prevention: ["Encourage ladybird beetles", "Yellow sticky traps", "Avoid excess nitrogen"],
    treatment: ["Neem oil (organic) first; Imidacloprid if severe"],
    costPerAcre: 500,
  },
  Cutworm: {
    type: "pest",
    driver: "any",
    window: "Seedling",
    prevention: ["Clean field bunds", "Flood/expose the soil before sowing"],
    treatment: ["Poison bait (bran + molasses) at dusk; spot treat"],
    costPerAcre: 500,
  },
  "Fall armyworm": {
    type: "pest",
    driver: "warm-wet",
    window: "Whorl stage (maize)",
    prevention: ["Early scouting for egg masses", "Pheromone traps", "Hand-pick + sand-in-whorl"],
    treatment: ["Spinetoram or Emamectin benzoate into the whorl at threshold"],
    costPerAcre: 1200,
  },
  Thrips: {
    type: "pest",
    driver: "hot-dry",
    window: "Vegetative to flowering",
    prevention: ["Blue sticky traps", "Adequate irrigation to break dry stress"],
    treatment: ["Neem first; Spinosad if severe"],
    costPerAcre: 700,
  },
  Mites: {
    type: "pest",
    driver: "hot-dry",
    window: "Warm dry spells",
    prevention: ["Avoid dusty field edges", "Conserve predatory mites"],
    treatment: ["Sulphur or Abamectin miticide (rotate modes of action)"],
    costPerAcre: 800,
  },
  Whitefly: {
    type: "pest",
    driver: "hot-dry",
    window: "Vegetative",
    prevention: ["Yellow sticky traps", "Reflective mulch", "Rogue virus-infected plants"],
    treatment: ["Neem; Diafenthiuron if severe (whitefly vectors mosaic viruses)"],
    costPerAcre: 800,
  },
  "Pod borer": {
    type: "pest",
    driver: "any",
    window: "Flowering to podding",
    prevention: ["Pheromone traps", "Bird perches", "Intercrop with mustard as trap"],
    treatment: ["Bt or Chlorantraniliprole at first pod set"],
    costPerAcre: 900,
  },
  "Mustard aphid": {
    type: "pest",
    driver: "hot-dry",
    window: "Flowering (cool dry)",
    prevention: ["Timely sowing to escape peak aphid", "Conserve ladybirds"],
    treatment: ["Neem; Dimethoate at economic threshold"],
    costPerAcre: 600,
  },
  "Fruit borer": {
    type: "pest",
    driver: "any",
    window: "Fruiting (chili)",
    prevention: ["Pheromone traps", "Remove and destroy bored fruits"],
    treatment: ["Emamectin benzoate / Bt sprays rotated"],
    costPerAcre: 1000,
  },

  // ── Diseases ──
  Blast: {
    type: "disease",
    driver: "warm-wet",
    window: "Tillering & heading (neck blast)",
    prevention: ["Resistant varieties", "Avoid excess/late nitrogen", "Balanced potash"],
    treatment: ["Tricyclazole at early lesion / boot stage (protectant timing)"],
    costPerAcre: 900,
  },
  "Bacterial leaf blight": {
    type: "disease",
    driver: "warm-wet",
    window: "After storms/flooding",
    prevention: ["Clean seed", "Avoid clipping in standing water", "Drain excess water"],
    treatment: ["Copper-based bactericide + drop nitrogen; no strong chemical cure — manage culturally"],
    costPerAcre: 700,
  },
  "Sheath blight": {
    type: "disease",
    driver: "warm-wet",
    window: "Late tillering, dense canopy",
    prevention: ["Wider spacing", "Avoid excess N", "Improve drainage/airflow"],
    treatment: ["Validamycin or Hexaconazole at first sheath lesions"],
    costPerAcre: 800,
  },
  "Brown spot": {
    type: "disease",
    driver: "humid",
    window: "Nutrient-stressed fields",
    prevention: ["Correct potassium/zinc deficiency", "Clean seed"],
    treatment: ["Mancozeb; fix the underlying nutrient stress"],
    costPerAcre: 600,
  },
  "Late blight": {
    type: "disease",
    driver: "warm-wet",
    window: "Cool (10–20°C) wet, foggy nights",
    prevention: ["Certified seed", "Wider ridges for airflow", "Preventive schedule in cool wet spells"],
    treatment: ["Protectant Mancozeb; switch to Cymoxanil/Metalaxyl once disease appears"],
    costPerAcre: 1400,
  },
  "Early blight": {
    type: "disease",
    driver: "warm-wet",
    window: "Older leaves, warm humid",
    prevention: ["Rotation", "Remove crop debris", "Adequate potassium"],
    treatment: ["Chlorothalonil or Mancozeb on a protectant schedule"],
    costPerAcre: 900,
  },
  "Wheat blast": {
    type: "disease",
    driver: "warm-wet",
    window: "Heading, warm humid",
    prevention: ["Early sowing to escape warm humid heading", "Clean seed", "Resistant varieties"],
    treatment: ["Strobilurin+triazole at head emergence in high-risk zones"],
    costPerAcre: 1100,
  },
  "Leaf rust": {
    type: "disease",
    driver: "humid",
    window: "Mid to late season",
    prevention: ["Resistant varieties", "Timely sowing"],
    treatment: ["Propiconazole at first pustules"],
    costPerAcre: 800,
  },
  "Turcicum leaf blight": {
    type: "disease",
    driver: "warm-wet",
    window: "Vegetative (maize)",
    prevention: ["Rotation", "Resistant hybrids", "Residue management"],
    treatment: ["Mancozeb / Propiconazole at first lesions"],
    costPerAcre: 900,
  },
  "Downy mildew": {
    type: "disease",
    driver: "warm-wet",
    window: "Cool humid",
    prevention: ["Seed treatment (Metalaxyl)", "Good drainage", "Rogue infected plants"],
    treatment: ["Metalaxyl-Mancozeb spray"],
    costPerAcre: 800,
  },
  "Stemphylium blight": {
    type: "disease",
    driver: "warm-wet",
    window: "Flowering (lentil), warm humid",
    prevention: ["Timely sowing", "Resistant lines", "Avoid dense stands"],
    treatment: ["Iprodione or Mancozeb at first symptoms"],
    costPerAcre: 700,
  },
  "Alternaria blight": {
    type: "disease",
    driver: "warm-wet",
    window: "Flowering–podding (mustard)",
    prevention: ["Clean seed", "Rotation", "Balanced nutrition"],
    treatment: ["Mancozeb / Iprodione protectant sprays"],
    costPerAcre: 700,
  },
  "White rust": {
    type: "disease",
    driver: "humid",
    window: "Cool humid (mustard)",
    prevention: ["Resistant varieties", "Field sanitation"],
    treatment: ["Metalaxyl-Mancozeb at first white pustules"],
    costPerAcre: 700,
  },
  "Yellow mosaic virus": {
    type: "disease",
    driver: "hot-dry",
    window: "Whitefly-active periods",
    prevention: ["Control whitefly vector", "Resistant varieties", "Rogue infected plants early"],
    treatment: ["No cure — manage the whitefly vector and remove infected plants"],
    costPerAcre: 600,
  },
  Anthracnose: {
    type: "disease",
    driver: "warm-wet",
    window: "Fruiting/ripening",
    prevention: ["Clean seed", "Avoid overhead irrigation", "Stake to keep fruit off soil"],
    treatment: ["Azoxystrobin or Mancozeb on a protectant schedule"],
    costPerAcre: 900,
  },
  "Leaf curl virus": {
    type: "disease",
    driver: "hot-dry",
    window: "Whitefly-active (chili)",
    prevention: ["Control whitefly", "Resistant varieties", "Barrier crops"],
    treatment: ["Manage vector; remove infected plants — no direct cure"],
    costPerAcre: 700,
  },
  "Damping off": {
    type: "disease",
    driver: "warm-wet",
    window: "Seedling/nursery",
    prevention: ["Raised seedbeds", "Seed treatment", "Avoid over-watering"],
    treatment: ["Drench with Copper oxychloride / Trichoderma bio-fungicide"],
    costPerAcre: 500,
  },
};

function genericInfo(name: string, isDisease: boolean): PestInfo {
  return {
    type: isDisease ? "disease" : "pest",
    driver: "any",
    window: "Monitor across the season",
    prevention: ["Field sanitation", "Resistant/tolerant varieties", "Regular scouting on economic thresholds"],
    treatment: [`Apply the DAE-recommended control for ${name} only when scouting exceeds threshold`],
    costPerAcre: 700,
  };
}

function driverActive(driver: Driver, weather?: WeatherReport): boolean {
  if (!weather || driver === "any") return driver === "any";
  const { avgTMaxC, totalRainMm7d } = weather.summary;
  const humidAvg = weather.daily.slice(0, 7).reduce((s, d) => s + d.humidityPct, 0) / 7;
  switch (driver) {
    case "warm-wet":
      return avgTMaxC >= 24 && (totalRainMm7d >= 25 || humidAvg >= 75);
    case "hot-dry":
      return avgTMaxC >= 30 && totalRainMm7d < 15;
    case "humid":
      return humidAvg >= 75;
    default:
      return false;
  }
}

export function computePestRisks(crop: CropRecord, weather?: WeatherReport): PestRisk[] {
  const names = [
    ...crop.commonPests.map((n) => ({ n, disease: false })),
    ...crop.commonDiseases.map((n) => ({ n, disease: true })),
  ];

  const risks: PestRisk[] = names.map(({ n, disease }) => {
    const info = KB[n] ?? genericInfo(n, disease);
    const active = driverActive(info.driver, weather);

    let riskLevel: RiskLevel = "low";
    const triggeredBy: string[] = [];
    if (weather) {
      if (active) {
        riskLevel = info.driver === "warm-wet" ? "high" : "medium";
        triggeredBy.push(
          info.driver === "warm-wet"
            ? `Warm + wet conditions (avg max ${weather.summary.avgTMaxC}°C, ${weather.summary.totalRainMm7d} mm/7d) favour ${n}.`
            : info.driver === "hot-dry"
              ? `Hot + dry conditions (avg max ${weather.summary.avgTMaxC}°C, low rain) favour ${n}.`
              : `Humid conditions favour ${n}.`,
        );
      } else {
        triggeredBy.push(`Current forecast is not strongly favourable to ${n}; stay on routine scouting.`);
      }
    } else {
      riskLevel = "medium";
      triggeredBy.push(`${n} is a known threat for ${crop.name}; weather not yet checked.`);
    }

    return {
      name: n,
      type: info.type,
      riskLevel,
      triggeredBy,
      window: info.window,
      prevention: info.prevention,
      treatment: info.treatment,
      estimatedTreatmentCostBdtPerAcre: info.costPerAcre,
      citations: [`kb:pest-${slug(n)}`, `kb:${crop.id}`, "kb:ipm-guide"],
    };
  });

  const order = { high: 0, medium: 1, low: 2 };
  risks.sort((a, b) => order[a.riskLevel] - order[b.riskLevel]);
  return risks;
}

function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}
