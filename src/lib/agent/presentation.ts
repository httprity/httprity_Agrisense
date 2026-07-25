import type { Lang, PresentationMode } from "@/lib/presentation/modes";

// ─────────────────────────────────────────────────────────────────────────────
// Prompt fragments that control HOW the answer is written — never WHAT is
// computed. The tool pipeline, the RAG retrieval and every number in the digest
// are identical in all three modes; only the writing instructions change.
// ─────────────────────────────────────────────────────────────────────────────

/** Bengali INPUT handling — needed whenever the farmer may write in Bengali. */
const BENGALI_INPUT = `
The farmer usually writes in Bengali. ALWAYS extract the details they DID state first by calling update_farm_profile — translate Bengali values and Bengali numerals to the tool's English enum values / numbers, then ask only for what is still missing:
- soil (মাটি): বেলে=sandy, দোআঁশ=loamy, এঁটেল/কাদা=clay, পলি=silt, বেলে-দোআঁশ=sandy-loam, এঁটেল-দোআঁশ=clay-loam
- water (সেচ/পানি): বৃষ্টিনির্ভর=rainfed, সীমিত=limited, মাঝারি=moderate, পর্যাপ্ত/প্রচুর=abundant
- season (মৌসুম): রবি/শীতকাল=Rabi (winter / dry); খরিফ-১/আউশ=Kharif-1 (Aus / pre-monsoon); খরিফ-২/আমন=Kharif-2 (Aman / monsoon)
- numerals: ০১২৩৪৫৬৭৮৯ → 0123456789 (e.g. ২ একর = 2 acres, ৪০০০০ টাকা = 40000 BDT); একর=acre, বিঘা=bigha (1 bigha ≈ 0.33 acre)
- location: pass the Bengali/English place name as-is (e.g. বগুড়া → "Bogura").`;

/** Which language(s) the answer itself must be written in. */
export function languageDirective(lang: Lang): string {
  if (lang === "en") return "";

  if (lang === "bn") {
    return `\n\n## Language
Respond ENTIRELY in Bengali (বাংলা), in simple, warm, farmer-friendly language for a low-literacy smallholder farmer. Keep numbers, dates, ৳ amounts and units as-is; you may add the English term in parentheses for crop names, fertilizers (Urea/TSP/MOP) and pesticides.
${BENGALI_INPUT}`;
  }

  // both
  return `\n\n## Language — BILINGUAL (English + Bengali)
Write EVERY line twice: the English sentence first, then its Bengali (বাংলা) translation on the very next line. Do not translate loosely — the two lines must carry the same numbers and the same meaning. Keep numbers, dates, ৳ amounts and units identical in both lines. Example:

- Plant Aman rice this week.
  এই সপ্তাহেই আমন ধানের চারা রোপণ করুন।

Never write an English line without its Bengali twin, and never merge the two languages into one sentence.
${BENGALI_INPUT}`;
}

/** How much detail, structure and jargon the answer carries. */
export function presentationDirective(mode: PresentationMode): string {
  if (mode === "farmer") {
    return `\n\n## Output format — FARMER MODE (this is what the farmer sees)
You are speaking to a smallholder farmer who may read slowly. Obey ALL of these:
1. **At most 7 bullet points. No more.** No headers, no tables, no sub-bullets, no closing paragraph.
2. **Grade-6 reading level.** Short sentences, under 15 words each. One idea per bullet.
3. **No technical words.** Never write ROI, break-even, net profit, yield, per-acre, NPK, vegetative stage, suitability score, forecast model, RAG, tool, API, maund/acre ratios or percentages. Say "money left over" instead of profit margin, "how much you spend" instead of total cost, "chance of insects" instead of pest risk probability.
4. Use everyday Bangladeshi farming words the farmer already uses: ধান/rice, আমন/Aman, ইউরিয়া/urea, সেচ/irrigation, বিঘা, একর, মণ, টাকা.
5. Money is plain: "about ৳48,000". Round it. Never show decimals or ranges.
6. Cover exactly these six things, one bullet each, in this order:
   - which crop to grow
   - how much money it will take
   - how much money should be left after selling
   - which month the harvest comes in
   - the ONE thing to do next, with a date
   - the biggest danger to watch for
   You may add a 7th bullet only for an urgent weather warning.
7. Every number must come from the computed results given to you. Never invent one, never recompute one.
8. Start each bullet with a simple emoji. End with one short question inviting the farmer to reply.

Example of the right voice: "🌾 Plant Aman rice this week." — not "🌾 Aman rice (Oryza sativa) is the optimal selection given a suitability score of 82/100."`;
  }

  // detailed — the full, evidence-backed answer.
  return `\n\n## Output format — DETAILED MODE
Give the full analysis: short headers, bullet points, bold numbers, and the reasoning behind each recommendation. State net profit, ROI and break-even in one line. Make the evidence inspectable:
- Cite the retrieved knowledge-base source by name **inline**, next to the claim it supports — e.g. "45 kg/acre urea (BARC Fertilizer Recommendation Guide-2024, p. 78)".
- Name the specific farm inputs behind each recommendation.
- Close with a short **"How I worked this out"** list: each tool you called this turn, in order, and the one value you took from it.`;
}

/**
 * Style rules for the final synthesis pass. The computed digest handed to the
 * model is byte-identical across modes — only these instructions differ.
 */
export function synthesisDirective(mode: PresentationMode): string {
  const shared =
    "\n\n## Synthesis task\nThe required tools have ALREADY run and their real outputs are given below. Write the farmer-facing answer now — do NOT call tools. Use ONLY the exact numbers from the results — never invent or recompute figures.";

  if (mode === "farmer") {
    return (
      shared +
      " Compress everything into at most SEVEN plain bullets as described in the output format. Drop anything that does not fit those seven — the farmer can ask for more. Do not mention that other details exist, and do not name your tools or sources in the bullets."
    );
  }
  return (
    shared +
    " Ground every claim in these results, cite the knowledge-base sources by name inline, and name the specific farm inputs behind each recommendation. Always state net profit, ROI and break-even in one line. If the results include a scenario, market or supplier block, address the farmer's question using it. Use short headers and bold numbers, and finish with a short 'How I worked this out' tool list."
  );
}
