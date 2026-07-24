import { llmVision, visionInfo } from "@/lib/llm/provider";
import { retrieve } from "@/lib/rag/retriever";
import { CROPS } from "@/data/crops";

// ─────────────────────────────────────────────────────────────────────────────
// Plant disease detection from a leaf image (Tier 2 bonus).
// Uses the active provider's vision model (GPT-4o or Gemini) to classify the
// disease, then GROUNDS the result against the AgriSense knowledge base (RAG)
// so treatment advice is cited, not just model recall.
// ─────────────────────────────────────────────────────────────────────────────

export interface LeafDiagnosis {
  isPlant: boolean;
  isHealthy: boolean;
  crop: string;
  disease: string;
  confidence: number; // 0..1
  severity: "none" | "low" | "moderate" | "high";
  symptoms: string[];
  treatment: string[];
  prevention: string[];
  visionModel: string;
  grounding: { title: string; source: string; text: string }[];
  disclaimer: string;
}

const KNOWN_DISEASES = Array.from(
  new Set(CROPS.flatMap((c) => c.commonDiseases)),
).join(", ");

const PROMPT = `You are an expert plant pathologist for Bangladeshi smallholder crops (rice, wheat, maize, potato, jute, lentil, mustard, mung bean, chili).
Analyze the attached leaf/plant photo and return STRICT JSON only, no prose, with this exact shape:
{
  "isPlant": boolean,            // false if the image is not a plant/leaf
  "isHealthy": boolean,
  "crop": string,               // best guess of the crop, or "unknown"
  "disease": string,            // specific disease name, or "Healthy" / "unknown". Prefer one of: ${KNOWN_DISEASES}
  "confidence": number,         // 0..1
  "severity": "none"|"low"|"moderate"|"high",
  "symptoms": string[],         // what you see in the image
  "treatment": string[],        // 2-4 practical treatment steps
  "prevention": string[]        // 2-3 preventive practices
}
Be honest about uncertainty. If the image is not a plant, set isPlant=false and disease="unknown".`;

export async function diagnoseLeaf(base64: string, mimeType: string): Promise<LeafDiagnosis> {
  const info = visionInfo();
  if (!info.available) {
    throw new Error(
      "Image diagnosis needs a vision model. Add OPENAI_API_KEY (gpt-4o) — or a GEMINI_API_KEY — to .env.local.",
    );
  }

  const raw = await llmVision(base64, mimeType, PROMPT);
  let parsed: any = {};
  try {
    // strip code fences if the model added them
    const cleaned = raw.replace(/^```json\s*/i, "").replace(/```\s*$/i, "").trim();
    parsed = JSON.parse(cleaned);
  } catch {
    parsed = { isPlant: true, isHealthy: false, disease: "unknown", confidence: 0.2, symptoms: [raw.slice(0, 200)] };
  }

  const disease: string = parsed.disease || "unknown";
  const healthy = !!parsed.isHealthy || /healthy/i.test(disease);

  // Ground the diagnosis in the KB (treatment/IPM references).
  let grounding: LeafDiagnosis["grounding"] = [];
  if (!healthy && parsed.isPlant !== false && disease !== "unknown") {
    try {
      const { hits } = await retrieve(`${disease} ${parsed.crop || ""} treatment prevention`, 2);
      grounding = hits.map((h) => ({ title: h.chunk.title, source: h.chunk.source, text: h.chunk.text }));
    } catch {
      grounding = [];
    }
  }

  return {
    isPlant: parsed.isPlant !== false,
    isHealthy: healthy,
    crop: parsed.crop || "unknown",
    disease: healthy ? "Healthy" : disease,
    confidence: typeof parsed.confidence === "number" ? Math.max(0, Math.min(1, parsed.confidence)) : 0.5,
    severity: parsed.severity || (healthy ? "none" : "moderate"),
    symptoms: Array.isArray(parsed.symptoms) ? parsed.symptoms.slice(0, 6) : [],
    treatment: Array.isArray(parsed.treatment) ? parsed.treatment.slice(0, 5) : [],
    prevention: Array.isArray(parsed.prevention) ? parsed.prevention.slice(0, 4) : [],
    visionModel: `${info.provider}:${info.model}`,
    grounding,
    disclaimer:
      "AI-assisted screening only. Confirm with a local DAE officer before applying chemicals, and always follow label rates.",
  };
}
