# AgriSense Knowledge Base — Authoritative Source Extraction Log

Extracted **24 July 2026** during the hackathon window. Source PDFs are kept in
this folder locally (gitignored for size; each is publicly downloadable at the
URL below). The machine-readable version of every value in this log lives in
[`src/data/authoritative.ts`](../src/data/authoritative.ts) — the **single
source of truth** that feeds both the RAG knowledge base text and the
computation engines (fertilizer scheduler, financial projection, season
planner). Change a value there and the retrieval corpus, the dashboard and the
plan all change together.

## Source Documents

| # | Document | Organization | Year | File | Public URL |
|---|---|---|---|---|---|
| 1 | **Fertilizer Recommendation Guide-2024** (FRG-2024) | Bangladesh Agricultural Research Council (BARC), Farmgate, Dhaka | 2024 (30 Oct) | `FRG-2024-English.pdf` (48 MB, 260 pp.) | http://apps.barc.gov.bd/fertilizer_recommendation/FRG%20English%2030.10.2024.pdf |
| 2 | **Yearbook of Agricultural Statistics of Bangladesh 2024** | Bangladesh Bureau of Statistics (BBS), Ministry of Planning | 2024 (Dec) | `BBS-Agri-Yearbook-2024.pdf` (12 MB, 696 pp.) | https://objectstorage.ap-dcc-gazipur-1.oraclecloud15.com/n/axvjbnqprylg/b/V2Ministry/o/office-bbs/2024/12/58f325576f9a47cc91e7d227e336e40f.pdf |
| 3 | **Fortnightly Foodgrain Outlook, Issue No. 465** (25 Jun 2026) | Food Planning & Monitoring Unit (FPMU), Ministry of Food — price data via Department of Agricultural Marketing (DAM) | 2026 | `FPMU-Foodgrain-Outlook-2026-06.pdf` (0.6 MB, 5 pp.) | https://objectstorage.ap-dcc-gazipur-1.oraclecloud15.com/n/axvjbnqprylg/b/V2Ministry/o/office-fpmu-mofood/2026/6/73c50651-e12f-4b21-b0b3-57dc2ba5b04f.pdf |

Page numbers below are the **printed** page numbers as they appear inside each
document (FRG-2024 printed page = PDF page − 15).

---

## 1. Fertilizer Recommendations — FRG-2024 (BARC)

Elemental nutrient recommendations, kg/ha, quoted at the **medium/low
soil-test boundary** (the upper bound of the "Medium" interpretation —
appropriate for intensively cropped soils; stated as an assumption in-app).
Product conversion: Urea 46% N · TSP 20% P · MoP 49.8% K · Gypsum 18% S;
1 ha = 2.47 acre.

| Crop | Yield goal (t/ha) | N | P | K | S (kg/ha) | Split method (verbatim summary) | FRG-2024 page |
|---|---|---|---|---|---|---|---|
| Boro rice | 7.5 | 116 | 12 | 80 | 12 | N in 3 equal splits: basal/establishment, early tillering, 5–7 d before panicle initiation; P, K, S basal | **p.72** |
| T. Aman rice | 6.0 | 60 | 10 | 54 | 8 | N splits as Boro; P, K, S basal | **p.73** |
| Aus rice | 5.0 | 48 | 8 | 44 | 6 | as rice | **p.73** |
| Wheat (irrigated) | 4.5 | 80 | 20 | 60 | 10 | ⅔ N basal; ⅓ N at 17–21 DAS after first irrigation | **p.75** |
| Maize (Rabi) | 11.0 | 160 | 36 | 90 | 24 | ⅓ N basal in furrows; ½ remainder 50–55 DAS; rest at tasselling 80–85 DAS | **p.76** |
| Jute (capsularis) | 3.5 | 60 | 8 | 44 | 12 | ½ N basal; rest 40–45 DAS | **p.78** |
| Lentil (Masur) | 1.8 | 14 | 10 | 16 | 8 | ALL basal; **with Rhizobium inoculum, N should NOT be used** | **p.83** |
| Mungbean | 2.0 | 12 | 10 | 16 | 8 | ALL basal; Rhizobium → no N | **p.84** |
| Mustard (B. juncea) | 2.0 | 60 | 16 | 50 | 16 | ½ N basal; ½ N at flower initiation ~25 DAS | **p.86** |
| Potato | 30.0 | 90 | 20 | 90 | 10 | ½ N + ½ K basal; rest at 30–35 DAP during earthing-up | **p.91** |
| Chilli | 2.5 | 50 | 24 | 60 | 8 | ½ N basal; rest in 3 splits at 25/50/70 DAP | **p.110** |

FRG-2024 also specifies Zn and B for many crops where soils test deficient
(same tables) — noted in the KB text; AgriSense advises a DAE soil test.

## 2. National Yields — BBS Yearbook 2024, Table 2.1.1 (pp. 41–44)

Official national averages, **kg per acre**, 2023-24 (1 maund = 37.32 kg).

| Crop | kg/acre | ≈ maund/acre | Note | BBS page |
|---|---|---|---|---|
| Boro rice (all) | 1,748 | 46.8 | HYV 1,687; Hybrid 1,936 | **p.41** |
| Aman rice (all) | 1,172 | 31.4 | HYV 1,246 | **p.41** |
| Aus rice (all) | 1,162 | 31.1 | | **p.41** |
| Wheat | 1,522 | 40.8 | | **p.41** |
| Maize | 3,718 | 99.6 | 2022-23 column (23-24 garbled in source) | **p.41** |
| Lentil (Masur) | 598.88 | 16.0 | | **p.41** |
| Mung | 368.09 | 9.9 | | **p.41** |
| Rape & Mustard | 557.44 | 14.9 | | **p.42** |
| Jute | 844 | 22.6 | 4.69 bales/acre × 180 kg/bale | **p.42** |
| Chillies (Rabi) | 2,934 | 19.7 (dried) | fresh weight; dry ≈ 25% | **p.42** |
| Potato | 9,355 | 250.7 | | **p.44** |

## 3. Official Crop Calendar — BBS Yearbook 2024, §1.8 (pp. 24–25)

| Crop | Sowing/transplanting window (verbatim) | BBS page |
|---|---|---|
| Aus paddy | Mid-March to Mid-April | **p.24** |
| Aman paddy (HYV transplant) | Late June to Mid-August | **p.24** |
| Boro paddy (HYV/Hybrid) | December to Mid-February | **p.24** |
| Wheat | November to December | **p.24** |
| Maize (Rabi) | Mid-October to Late December | **p.24** |
| Potato | Mid-September to November | **p.24** |
| Jute (White / Tossa) | Early March to Mid-April / Mid-April to Early May | **p.24** |
| Rape & Mustard | Mid-October to Mid-November | **p.25** |
| Masur (Lentil) | Mid-October to Mid-November | **p.25** |

(Mungbean and chilli windows are not individually listed in §1.8; AgriSense
uses DAE-practice windows consistent with the BBS season definitions, labelled
as such.)

## 4. Prices — FPMU Fortnightly Foodgrain Outlook #465, 25 Jun 2026 (via DAM)

| Value | Figure | FPMU page |
|---|---|---|
| **Boro paddy — Govt. procurement price 2026** | **Tk 36.0/kg** (= ৳1,343/maund) | **p.5** |
| Coarse rice (Aman-Ufsi) wholesale, Dhaka, as of 18 Jun 2026 | Tk 45.0/kg | **p.1** |
| Atta wholesale, Dhaka, as of 18 Jun 2026 | Tk 36.5/kg | **p.1** |
| Parboiled rice procurement 2026 | Tk 49.0/kg | **p.5** |

Non-foodgrain farmgate prices (lentil, mustard, mung, potato, jute, chilli,
maize) are **reference values from DAM market ranges**, labelled as such in-app
and in the README; they should be verified against the DAM daily bulletin
(market.dam.gov.bd) at sale time.

---

## Final Report — value → source → page

| Value in AgriSense | Source Document | Page |
|---|---|---|
| Urea/TSP/MoP/Gypsum doses, all 11 crops | FRG-2024 (BARC) | 72–110 (per crop above) |
| Fertilizer split timings (all crops) | FRG-2024 (BARC) | 72–110 |
| "Pulses + Rhizobium → no N fertilizer" | FRG-2024 (BARC) | 83–84 |
| Expected yield, all 11 crops | BBS Yearbook 2024, Table 2.1.1 | 41–44 |
| Sowing windows (9 of 11 crops) | BBS Yearbook 2024, §1.8 Crop Calendar | 24–25 |
| Boro paddy price (৳1,343/maund) | FPMU Outlook #465 (Govt. procurement) | 5 |
| Rice/atta wholesale reference | FPMU Outlook #465 (via DAM) | 1 |
| Other crop prices | DAM market ranges (reference, labelled) | — |
| Per-acre production costs | Team estimates calibrated to Bangladesh BCR ≈ 1.4–2.0 (labelled as estimates) | — |
| Pest/disease knowledge, IPM practices | DAE IPM guidance (paraphrased, labelled) | — |
