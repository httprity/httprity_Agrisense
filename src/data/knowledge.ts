// ─────────────────────────────────────────────────────────────────────────────
// AgriSense knowledge base (source corpus for RAG).
// Content is compiled/paraphrased from PUBLICLY AVAILABLE Bangladesh agronomic
// references: BARI Fertilizer Recommendation Guide (FRG) 2018, BRRI rice
// production guides, DAE crop calendars, BADC input guidance, and FAO crop water
// notes. Figures are per-acre unless stated (1 maund = 37.32 kg; 1 ha = 2.47 acre).
// This corpus is chunked and embedded by the retriever; the agent grounds its
// crop / fertilizer / season / pest advice in what it retrieves here.
// ─────────────────────────────────────────────────────────────────────────────

import { FRG_FERTILIZER, BBS_YIELDS, BBS_CALENDAR, PRICES, frgToProductsPerAcre, bbsYieldMaundPerAcre } from "./authoritative";

export interface KbDoc {
  id: string;
  title: string;
  source: string;
  text: string;
}

const CROP_LABEL: Record<string, string> = {
  "boro-rice": "Boro rice", "aman-rice": "T. Aman rice", "aus-rice": "Aus rice",
  wheat: "Wheat", maize: "Maize", jute: "Jute", potato: "Potato",
  lentil: "Lentil (Masur)", mustard: "Mustard", "mung-bean": "Mungbean", chili: "Chilli",
};

/** Fertilizer doc generated from the FRG-2024 records (with printed page numbers). */
function buildFrgText(): string {
  const rows = Object.entries(FRG_FERTILIZER)
    .map(([id, r]) => {
      const p = frgToProductsPerAcre(id);
      return `${CROP_LABEL[id] ?? id} (FRG-2024 p.${r.page}, yield goal ${r.yieldGoalTHa} t/ha): N ${r.nKgHa}, P ${r.pKgHa}, K ${r.kKgHa}, S ${r.sKgHa} kg/ha at the medium/low soil-test boundary — equivalent to about Urea ${p.ureaKgPerAcre}, TSP ${p.tspKgPerAcre}, MoP ${p.mopKgPerAcre}, Gypsum ${p.gypsumKgPerAcre} kg per acre. Application: ${r.method}`;
    })
    .join(" ");
  return (
    `Nutrient recommendations below are from the official Fertilizer Recommendation Guide-2024 (BARC, published 30 October 2024), using the medium/low soil-test boundary appropriate for Bangladesh's intensively cropped soils; product conversion assumes Urea 46% N, TSP 20% P, MoP 49.8% K, Gypsum 18% S, and 1 ha = 2.47 acre. ` +
    rows +
    ` General FRG principles: P, K (at least half), S and Zn move slowly and go in as BASAL at final land preparation; N leaches and must be split; pulses inoculated with Rhizobium need NO nitrogen fertilizer (FRG-2024 pp.83–84). FRG-2024 also recommends Zn and B for many crops where soils test deficient — confirm with a local DAE soil test. Applying urea immediately before heavy rain can lose a large share of N to runoff and leaching — delay top-dressing until 2–3 days after heavy rain.`
  );
}

/** Yield + price economics doc generated from BBS Table 2.1.1 and FPMU #465. */
function buildEconomicsText(): string {
  const yields = Object.entries(BBS_YIELDS)
    .map(([id, r]) => `${CROP_LABEL[id] ?? id}: ${r.kgPerAcre} kg/acre (≈${bbsYieldMaundPerAcre(id)} maund/acre${id === "chili" ? ", dried-equivalent" : ""}) [BBS 2024, Table 2.1.1, p.${r.page}${r.note ? "; " + r.note : ""}]`)
    .join(". ");
  const prices = Object.entries(PRICES)
    .map(([id, r]) => `${CROP_LABEL[id] ?? id}: ৳${r.bdtPerMaund}/maund (${r.official ? "OFFICIAL — " : "reference — "}${r.source})`)
    .join(". ");
  return (
    `National average yields, 2023-24, from the BBS Yearbook of Agricultural Statistics 2024 (Table 2.1.1, printed pp.41–44; 1 maund = 37.32 kg): ${yields}. ` +
    `Farmgate price references: ${prices}. ` +
    `Profit = yield × price − total cost. ROI (%) = net profit ÷ total cost × 100. Break-even yield = total cost ÷ price; break-even price = total cost ÷ expected yield. Benefit-cost ratios for Bangladesh smallholder field crops typically fall between about 1.4 and 2.0 (ROI ≈ 40–100%); treat higher projections with caution and always compare the break-even price to the realistic farmgate price before committing.`
  );
}

/** Crop calendar doc generated from BBS §1.8 (printed pp.24–25). */
function buildCalendarText(): string {
  const rows = Object.entries(BBS_CALENDAR)
    .map(([id, w]) => `${CROP_LABEL[id] ?? id}: ${w.label} [BBS 2024, §1.8 Crop Calendar, p.${w.page}]`)
    .join(". ");
  return (
    `Official sowing/transplanting windows from the BBS Yearbook of Agricultural Statistics 2024, §1.8 Crop Calendar of Bangladesh (printed pp.24–25): ${rows}. ` +
    `Bangladesh's three cropping seasons: Kharif-1 (Aus/pre-monsoon, roughly March–June, hot with rising rain), Kharif-2 (Aman/monsoon, roughly late June–November, warm and wet, dominated by rain-fed transplanted Aman), and Rabi (winter/dry, roughly mid-October–March, cool and dry — the main season for irrigated Boro, wheat, maize, potato, lentil and mustard, all dependent on irrigation because Rabi rainfall is low). Matching the crop to its official window is the first hard constraint: sowing inside the window uses the live weather forecast; a window months away is planned on seasonal climate norms.`
  );
}

// Provenance for each document: publisher, publication year and a public URL.
// The text above is paraphrased/compiled from these publicly available sources.
export const DOC_META: Record<string, { publisher: string; year: number; url?: string }> = {
  "seasons-bangladesh": {
    publisher: "Bangladesh Bureau of Statistics — Yearbook of Agricultural Statistics 2024, §1.8 Crop Calendar (pp.24–25)",
    year: 2024,
    url: "https://objectstorage.ap-dcc-gazipur-1.oraclecloud15.com/n/axvjbnqprylg/b/V2Ministry/o/office-bbs/2024/12/58f325576f9a47cc91e7d227e336e40f.pdf",
  },
  "soil-suitability": { publisher: "Soil Resource Development Institute (SRDI)", year: 2022, url: "http://srdi.gov.bd" },
  "fertilizer-guide": {
    publisher: "Bangladesh Agricultural Research Council (BARC) — Fertilizer Recommendation Guide-2024",
    year: 2024,
    url: "http://apps.barc.gov.bd/fertilizer_recommendation/FRG%20English%2030.10.2024.pdf",
  },
  "rice-production": { publisher: "Bangladesh Rice Research Institute (BRRI)", year: 2020, url: "http://brri.gov.bd" },
  "wheat-maize": { publisher: "Bangladesh Wheat & Maize Research Institute (BWMRI)", year: 2021, url: "http://bwmri.gov.bd" },
  "potato-guide": { publisher: "BARI Tuber Crops Research Centre (TCRC)", year: 2021, url: "http://bari.gov.bd" },
  "pulses-oilseeds": { publisher: "BARI Pulse & Oilseed Research Centres", year: 2021, url: "http://bari.gov.bd" },
  "irrigation-water": { publisher: "FAO — Crop Water Requirements (Irrigation & Drainage 56)", year: 2012, url: "https://www.fao.org/land-water" },
  "ipm-guide": { publisher: "DAE Integrated Pest Management Programme", year: 2020, url: "http://dae.gov.bd" },
  "cost-yield-economics": {
    publisher: "BBS Yearbook of Agricultural Statistics 2024 (Table 2.1.1, pp.41–44) & FPMU Fortnightly Foodgrain Outlook #465, 25 Jun 2026 (prices via DAM)",
    year: 2026,
    url: "https://objectstorage.ap-dcc-gazipur-1.oraclecloud15.com/n/axvjbnqprylg/b/V2Ministry/o/office-fpmu-mofood/2026/6/73c50651-e12f-4b21-b0b3-57dc2ba5b04f.pdf",
  },
  "crop-suitability": { publisher: "AgriSense synthesis of DAE/BARI guidance", year: 2024 },
  "postharvest-marketing": { publisher: "FAO & Dept. of Agricultural Marketing (DAM)", year: 2015, url: "https://www.fao.org" },
};

export const KB_DOCS: KbDoc[] = [
  {
    id: "seasons-bangladesh",
    title: "Cropping seasons and official crop calendar of Bangladesh",
    source: "BBS Yearbook of Agricultural Statistics 2024, §1.8 Crop Calendar",
    // GENERATED from the same BBS calendar records the season planner uses.
    text: buildCalendarText(),
  },
  {
    id: "soil-suitability",
    title: "Soil types and crop suitability",
    source: "BARC Land & Soil Resources; SRDI",
    text: `Soil texture strongly determines which crops thrive. Clay and clay-loam soils hold water well and are ideal for rice (Boro, Aman) because they retain standing water; they are poor for tubers and many pulses that need drainage. Loam and sandy-loam soils drain well and warm quickly, making them ideal for potato, wheat, maize, vegetables, and oilseeds like mustard. Sandy soils drain fast and hold few nutrients, so they need more frequent, split irrigation and fertilizer; low-water pulses can still work. Silt-loam is versatile and supports both rice and upland crops. Waterlogging on heavy clay raises the risk of root diseases in non-rice crops. A simple rule: water-loving rice on clay; drainage-loving tubers, cereals and oilseeds on loam and sandy-loam.`,
  },
  {
    id: "fertilizer-guide",
    title: "Fertilizer recommendation and split application (FRG-2024)",
    source: "BARC Fertilizer Recommendation Guide-2024",
    // GENERATED from the same authoritative records the fertilizer engine uses
    // (src/data/authoritative.ts) — change a value there and this text, the
    // retrieval index and the computed plan all change together.
    text: buildFrgText(),
  },
  {
    id: "rice-production",
    title: "Rice production guide (Boro, Aman, Aus)",
    source: "BRRI; DAE",
    text: `Boro is the fully irrigated dry-season rice, transplanted December–February and harvested April–May, with the highest yield potential (about 55–70 maund/acre) but the highest irrigation cost. Aman is rain-fed monsoon rice, transplanted July–August and harvested November–December, needing supplemental irrigation only during dry spells. Aus is short-duration pre-monsoon rice (about 110 days). Key rice stages: land preparation and puddling; transplanting at 20–25 day seedling age; early tillering; maximum tillering; panicle initiation; flowering; and maturity. The most drought-sensitive stages are panicle initiation and flowering — never let the field dry at flowering. Maintain 2–5 cm standing water during tillering. Drain the field about 7–10 days before harvest for even ripening. Major diseases are blast (worst in warm humid weather with high nitrogen) and bacterial leaf blight (spreads after storms and flooding).`,
  },
  {
    id: "wheat-maize",
    title: "Wheat and maize guide",
    source: "BARI Wheat & Maize Research; DAE",
    text: `Wheat is a Rabi cereal sown November–early December; timely sowing is critical because wheat is heat-sensitive after flowering and late sowing sharply cuts yield. Wheat needs about 3–4 irrigations, the most important at crown-root initiation (18–21 days after sowing). Wheat blast is an emerging threat in warm humid heading conditions — early sowing helps the crop escape it. Maize is a heavy feeder grown mainly in Rabi with high yield potential (about 80–110 maund/acre). Maize needs high nitrogen and responds strongly to irrigation at the knee-high, tasseling and grain-fill stages. Fall armyworm is the dominant modern maize pest, attacking the whorl; scout early for egg masses and treat the whorl at threshold. Turcicum leaf blight appears in warm wet vegetative conditions.`,
  },
  {
    id: "potato-guide",
    title: "Potato production guide",
    source: "BARI Tuber Crops Research; DAE",
    text: `Potato is a Rabi crop grown on well-drained loam/sandy-loam, planted November and harvested January–February over about 90–100 days. Seed (tuber) is the single largest cost. Potato is a heavy feeder needing high NPK. The defining risk is LATE BLIGHT, which explodes in cool (10–20°C), wet, foggy weather — protectant fungicide (Mancozeb) must be applied BEFORE the disease appears in high-risk cool wet spells, switching to systemic fungicides (Cymoxanil, Metalaxyl) once it is present. Earthing-up (ridging) improves tuber development and reduces greening. Stop irrigation about 10 days before harvest and cut haulms to firm the skin. Store in cold storage or well-ventilated conditions; potato is perishable and glut-prone at harvest, so sell strategically.`,
  },
  {
    id: "pulses-oilseeds",
    title: "Pulses and oilseeds (lentil, mustard, mung)",
    source: "BARI Pulse & Oilseed Research; DAE",
    text: `Lentil (masur) is a low-input Rabi pulse sown October–November, about 110 days, that fixes atmospheric nitrogen and improves soil — an excellent rotation crop after rice. It needs little urea but responds to phosphorus (TSP). Main disease is stemphylium blight in warm humid flowering weather. Mustard is a short-duration (about 85–90 days) Rabi oilseed that fits between two rice crops; it is sulphur-responsive (apply gypsum) and threatened by mustard aphid in cool dry flowering periods and by Alternaria blight. Mung bean is a very short-duration (about 65 days) pulse for Kharif-1 or late Rabi, an excellent catch crop and nitrogen fixer; yellow mosaic virus (spread by whitefly) is its main threat, so controlling whitefly is essential. Pulses and oilseeds diversify income and reduce fertilizer bills.`,
  },
  {
    id: "irrigation-water",
    title: "Irrigation and water management",
    source: "FAO Crop Water Requirements; BADC",
    text: `Crop water requirement over a season varies widely: Boro rice needs about 1000–1200 mm (mostly irrigation), Aman about 600–700 mm (mostly rain), maize about 450–500 mm, wheat about 350 mm, potato about 500 mm, and low-water pulses like lentil and mung about 250–300 mm. Irrigate at the crop's critical stages rather than by the calendar: for cereals the reproductive/flowering stage is most sensitive to water stress. Check soil moisture before irrigating — if recent rain has wet the root zone, skip the irrigation to save cost and avoid waterlogging. Over-irrigation wastes money, leaches nitrogen, and invites root disease. For rice, alternate wetting and drying (AWD) can cut water use 20–30% without yield loss on suitable soils. Rain-fed farms should choose lower-water crops and conserve moisture with mulching and timely weeding.`,
  },
  {
    id: "ipm-guide",
    title: "Integrated Pest Management (IPM) principles",
    source: "DAE IPM; BRRI; BARI",
    text: `IPM controls pests with the least cost and chemical use. Start with prevention: resistant/tolerant varieties, clean seed, field sanitation, balanced fertilization (excess nitrogen invites pests and disease), and proper spacing for airflow. Monitor by regular scouting and act only when a pest crosses its economic threshold — calendar spraying wastes money and flares secondary pests. Conserve natural enemies (spiders, ladybird beetles) and use pheromone/light/sticky traps. Warm and wet weather favours fungal diseases (blast, blight, sheath blight); hot and dry weather favours sucking pests (aphids, thrips, mites). Use protectant fungicides before disease onset in high-risk weather. Rotate chemical modes of action to prevent resistance, and always follow the label and local DAE advice. Neem-based and biological options (Bt, Trichoderma) are low-cost first lines.`,
  },
  {
    id: "cost-yield-economics",
    title: "Official yields, prices and farm economics (BBS 2024 / FPMU 2026)",
    source: "BBS Yearbook 2024 Table 2.1.1; FPMU Fortnightly Foodgrain Outlook #465 (via DAM)",
    // GENERATED from the same yield/price records the financial engine uses.
    text: buildEconomicsText(),
  },
  {
    id: "crop-suitability",
    title: "Choosing the right crop for a farm profile",
    source: "AgriSense synthesis of DAE/BARI guidance",
    text: `Choosing a crop should weigh, in order: (1) season fit — the crop must belong to the target season; (2) soil fit — rice on clay/clay-loam, tubers/cereals/oilseeds on loam/sandy-loam; (3) water availability — match the crop's water need (low/medium/high) to whether the farm is rain-fed, limited, moderate or abundant in irrigation; (4) weather outlook — the live forecast temperature and rainfall must suit the crop's optimal range and not create waterlogging or drought stress at planting; (5) budget — the crop's per-acre input cost times the plot size must fit the farmer's budget; and (6) profit and risk — estimate margin and break-even and weigh pest/disease pressure. A crop that scores well on season, soil and water but busts the budget or has a negative break-even is not a good recommendation. Always name the specific inputs behind a recommendation so the farmer can trust and verify it.`,
  },
  {
    id: "postharvest-marketing",
    title: "Post-harvest handling and marketing",
    source: "DAM; FAO post-harvest notes",
    text: `Post-harvest losses erode profit. Dry grain to safe moisture (about 12–14% for rice/wheat) before storage to prevent mould and insect damage. Use airtight or hermetic storage for pulses to stop bruchid beetles. Perishables like potato and chili need cold storage or rapid sale — storing them without proper facilities causes heavy spoilage. On price: farmgate prices typically hit a floor at peak harvest when everyone sells at once, then recover. For storable crops (rice, wheat, lentil, mustard), holding part of the harvest for a few weeks and selling in tranches can raise the average price above the harvest floor, provided storage and interest costs stay below the expected price gain. For perishables, the storage/spoilage cost usually outweighs the gain, so sell soon after harvest. Aggregating with neighbours improves bargaining power over middlemen.`,
  },
];
