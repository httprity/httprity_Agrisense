import type { FarmProfile } from "@/lib/types";

// ─────────────────────────────────────────────────────────────────────────────
// Deterministic profile extraction from free text — handles BOTH English and
// Bengali (values + Bengali numerals). Run before the LLM so the farm profile is
// captured reliably even when the model is conservative about tool-calling in
// Bengali. Returns a patch shaped for the update_farm_profile tool (location as
// a place-name string for geocoding).
// ─────────────────────────────────────────────────────────────────────────────

const BN_DIGITS: Record<string, string> = {
  "০": "0", "১": "1", "২": "2", "৩": "3", "৪": "4",
  "৫": "5", "৬": "6", "৭": "7", "৮": "8", "৯": "9",
};
function bnToAscii(s: string): string {
  return s.replace(/[০-৯]/g, (d) => BN_DIGITS[d] || d);
}

const EN_DISTRICTS = [
  "Dhaka", "Bogura", "Bogra", "Rangpur", "Rajshahi", "Khulna", "Sylhet", "Barisal", "Comilla",
  "Cumilla", "Mymensingh", "Jessore", "Jashore", "Dinajpur", "Faridpur", "Tangail", "Pabna",
  "Kushtia", "Noakhali", "Feni", "Gazipur", "Narsingdi", "Jamalpur", "Naogaon", "Natore",
  "Chattogram", "Chittagong", "Cox's Bazar", "Gopalganj", "Madaripur", "Sirajganj",
];

const BN_DISTRICTS: Record<string, string> = {
  "বগুড়া": "Bogura", "ঢাকা": "Dhaka", "রংপুর": "Rangpur", "রাজশাহী": "Rajshahi", "খুলনা": "Khulna",
  "সিলেট": "Sylhet", "বরিশাল": "Barisal", "ময়মনসিংহ": "Mymensingh", "যশোর": "Jessore",
  "দিনাজপুর": "Dinajpur", "কুমিল্লা": "Comilla", "চট্টগ্রাম": "Chittagong", "পাবনা": "Pabna",
  "টাঙ্গাইল": "Tangail", "নওগাঁ": "Naogaon", "নাটোর": "Natore", "সিরাজগঞ্জ": "Sirajganj",
  "কুষ্টিয়া": "Kushtia", "ফরিদপুর": "Faridpur", "গাজীপুর": "Gazipur", "জামালপুর": "Jamalpur",
  "নোয়াখালী": "Noakhali", "রাজবাড়ী": "Rajbari", "মেহেরপুর": "Meherpur",
};

export function extractProfile(message: string): Partial<FarmProfile> {
  const raw = message;
  const norm = bnToAscii(message);
  const m = norm.toLowerCase();
  const patch: any = {};

  // ── Farm size (acre / bigha, English or Bengali unit) ──
  // The lookbehind stops "-5 acres" being read as a positive 5.
  const acre = m.match(/(?<!-)(\d+(?:\.\d+)?)\s*(acre|একর)/);
  const bigha = m.match(/(?<!-)(\d+(?:\.\d+)?)\s*(bigha|বিঘা)/);
  const acres = acre
    ? parseFloat(acre[1])
    : bigha
      ? Math.round(parseFloat(bigha[1]) * 0.33 * 100) / 100
      : NaN;
  // Ignore absurd or unparseable areas rather than planning a 999,999-acre farm.
  if (Number.isFinite(acres) && acres > 0 && acres <= 1000) patch.farmSizeAcres = acres;

  // ── Budget ──
  // The capture MUST start with a digit. A bare `[\d,]+` also matches the comma
  // in "…65000 taka, Aman season", which parses to NaN and silently poisons the
  // whole profile (NaN budget ⇒ NaN suitability scores ⇒ ranking collapses).
  const budget =
    m.match(/(?:৳|tk|taka|bdt|টাকা)\s*(\d[\d,]*)/) ||
    m.match(/(\d[\d,]{2,})\s*(?:৳|taka|tk|bdt|টাকা)/);
  const budgetValue = budget ? parseInt(budget[1].replace(/,/g, ""), 10) : NaN;
  if (Number.isFinite(budgetValue) && budgetValue > 0) patch.budgetBDT = budgetValue;

  // ── Soil ──
  if (/\bsandy[-\s]?loam|বেলে[\s-]?দোআঁশ/.test(raw) || /\bsandy[-\s]?loam/.test(m)) patch.soilType = "sandy-loam";
  else if (/\bclay[-\s]?loam|এঁটেল[\s-]?দোআঁশ|এটেল[\s-]?দোআঁশ/.test(raw) || /\bclay[-\s]?loam/.test(m)) patch.soilType = "clay-loam";
  else if (/\bsilt[-\s]?loam/.test(m)) patch.soilType = "silt-loam";
  else if (/দোআঁশ|দোয়াশ/.test(raw) || /\bloam/.test(m)) patch.soilType = "loamy";
  else if (/বেলে/.test(raw) || /\bsandy/.test(m)) patch.soilType = "sandy";
  else if (/এঁটেল|এটেল|কাদা/.test(raw) || /\bclay/.test(m)) patch.soilType = "clay";
  else if (/পলি/.test(raw) || /\bsilt/.test(m)) patch.soilType = "silt";

  // ── Water availability ──
  if (/বৃষ্টিনির্ভর|বৃষ্টি[\s-]?নির্ভর/.test(raw) || /rain[-\s]?fed|rainfed|no irrigation/.test(m)) patch.waterAvailability = "rainfed";
  else if (/সীমিত/.test(raw) || /limited water|scarce water|little water/.test(m)) patch.waterAvailability = "limited";
  else if (/পর্যাপ্ত|প্রচুর/.test(raw) || /abundant|plenty of water|canal|river|deep tube ?well/.test(m)) patch.waterAvailability = "abundant";
  else if (/মাঝারি|সেচ/.test(raw) || /moderate|tube ?well|shallow|irrigation/.test(m)) patch.waterAvailability = "moderate";

  // ── Season ──
  if (/আউশ|রবি[\s-]?পূর্ব/.test(raw) || /\baus\b|pre[-\s]?monsoon|kharif[-\s]?1/.test(m)) patch.targetSeason = "Kharif-1 (Aus / pre-monsoon)";
  else if (/আমন/.test(raw) || /\baman\b|monsoon|kharif[-\s]?2/.test(m)) patch.targetSeason = "Kharif-2 (Aman / monsoon)";
  else if (/রবি|শীত/.test(raw) || /\brabi\b|\bboro\b|winter|dry season/.test(m)) patch.targetSeason = "Rabi (winter / dry)";

  // ── Location (Bengali district → English, else English district, else "in X") ──
  let loc: string | undefined;
  for (const [bn, en] of Object.entries(BN_DISTRICTS)) {
    if (raw.includes(bn)) { loc = en; break; }
  }
  if (!loc) {
    const dist = EN_DISTRICTS.find((d) => m.includes(d.toLowerCase()));
    if (dist) loc = dist;
  }
  if (!loc) {
    const mLoc = raw.match(/\b(?:in|at|near|from)\s+([A-Z][a-zA-Z'\s]{2,25})/);
    if (mLoc) loc = mLoc[1].trim();
  }
  if (loc) (patch as any).location = loc;

  return patch;
}
