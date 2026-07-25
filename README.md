# 🌾 AgriSense AI — team **httprity**

> An **autonomous agricultural advisor** that takes a Bangladeshi smallholder farmer from an empty field to a **costed, weather-aware season plan** — and keeps advising through harvest.

Built for the **Bdapps Agentic AI Hackathon** (IUT 12th ICT Fest, final round). AgriSense is an **agent, not a chatbot**: it holds a conversation to gather the farm's specifics, calls real external services, runs deterministic arithmetic, sequences steps across a whole season, and explains every recommendation in terms the farmer can act on and trust.

---

## ✨ What it does (in one screen)

From a single vague message — _"I have 2 acres of loamy soil in Bogura, moderate irrigation, ৳40,000 budget, for the Rabi season, what should I plant?"_ — AgriSense:

1. **Extracts & remembers** the farm profile, asking targeted follow-ups only for what's missing.
2. Calls the **live Open-Meteo weather API** for a real 14-day forecast.
3. **Retrieves grounded agronomy** from a RAG knowledge base (BARI/BRRI/DAE references).
4. **Ranks 3–4 crops** by soil, season, water and the actual forecast, each with reasons.
5. Builds a **dated season calendar** (land prep → harvest) with weather-triggered warnings.
6. Computes an **itemized, inspectable financial projection** (cost, yield, revenue, net profit, ROI, break-even).
7. Produces a **fertilizer & irrigation schedule**, **pest/disease risk**, **scenario simulations**, **market advice**, **supplier comparison**, **leaf-photo disease detection**, and a **bdapps CaaS payment** with receipt.

Every number is shown in a **live Agent Trace** — the tool call, the parameters sent, and the raw values returned — so a judge can confirm it came from a real call, not the model's imagination.

---

## 🚀 Quick start (2 minutes, 100% free)

**Prerequisites:** Node.js 18+ (tested on Node 20).

```bash
npm install
```

Add **one** LLM provider key to `.env.local` (a template `.env.local` is already included):

- **OpenAI** (preferred — best function-calling + `gpt-4o` vision for leaf diagnosis): key from https://platform.openai.com/api-keys → set `OPENAI_API_KEY=`
- **or Google Gemini** (free tier — chat + embeddings + vision): key from https://aistudio.google.com/apikey → set `GEMINI_API_KEY=`

If both are set, OpenAI is used (override with `LLM_PROVIDER=gemini`). Then:

```bash
npm run dev
```

Open **http://localhost:3000**.

> **No key? It still runs.** With no provider key, AgriSense falls back to a built-in **deterministic agronomy engine** that runs the exact same real tools (weather, RAG, recommender, planner, financials, fertilizer, pests) and produces a full grounded plan. A key adds free-form conversational reasoning and image diagnosis on top. The demo never dead-ends.

Run the tests:

```bash
npm test
```

### Deploying

For the in-person demo, run a production build on any machine with a **writable filesystem** (your laptop, or a VPS):

```bash
npm run build && npm start   # serves http://localhost:3000
```

AgriSense persists farm memory, the bdapps operator balance and the RAG vector-index cache as JSON under `.data/`. That directory must be writable:

- **Laptop / VPS / container** (recommended for the demo) — full functionality.
- **Serverless** (Vercel, Netlify) — the filesystem is read-only, so cross-session memory and the bdapps balance won't persist between requests. The app **degrades gracefully rather than crashing**: every answer, checkout receipt and recommendation still returns; only persistence is skipped, and RAG runs BM25-lexical (semantic embeddings re-compute per cold start). If you deploy to a URL for the submission link, prefer a long-running Node host so the persistence and payment features work as shown.

`.data/` is git-ignored, so a fresh host starts with empty memory and a full 5,000 BDT demo balance.

---

## 🧠 The five agentic behaviors (what judges look for)

| Behavior | How AgriSense demonstrates it |
|---|---|
| **1. Tool use** | Calls the real **Open-Meteo** API and uses the returned rainfall/temperature in its output. All financial, planning and RAG results come from tools, never invented. |
| **2. Multi-step planning** | One farmer request chains `update_farm_profile → get_weather → search_knowledge_base → recommend_crops → create_season_plan → compute_financials → fertilizer_schedule → assess_pest_risk` (8+ dependent tool calls, visible in the trace). |
| **3. Handling missing info** | Detects exactly which of the six required fields are missing and asks **targeted follow-ups** — it never guesses location, budget, soil, etc. |
| **4. Memory** | Persists the farm profile, conversation and computed artifacts to disk (`.data/farms.json`), keyed by `farmId` in the browser — so the farm is remembered **across sessions**, not just within one chat. |
| **5. Explainability** | Every recommendation names the specific inputs behind it: _"Apply 14 kg urea on 2026-08-05 — but heavy rain (25.5 mm) is forecast that day, so delay 2–3 days to cut ~30% nitrogen runoff."_ |

---

## 🏗️ Architecture

Single **Next.js 14 (App Router) + TypeScript** application — one process, one command.

```
Browser (React)  ──►  /api/agent (NDJSON stream)  ──►  Agent Orchestrator
   │  live trace + dashboard                              │  Gemini tool-use loop
   │                                                       ▼
   │                                            ┌──────────────────────────┐
   │                                            │  Tools (all real)        │
   │                                            │  • get_weather ─────────►│ Open-Meteo API (live)
   │                                            │  • search_knowledge_base►│ Hybrid RAG (BM25 + embeddings)
   │                                            │  • recommend_crops       │ deterministic scorer
   │                                            │  • create_season_plan    │ dated calendar
   │                                            │  • compute_financials    │ inspectable math
   │                                            │  • fertilizer_schedule   │
   │                                            │  • assess_pest_risk      │
   │                                            │  • simulate_scenario     │
   │                                            │  • market_intel          │
   │                                            │  • find_suppliers        │
   │                                            │  • bdapps_checkout ─────►│ bdapps CaaS sandbox
   │                                            └──────────────────────────┘
   └──► Persistent memory (.data/farms.json), keyed by farmId
```

- **LLM:** **provider-agnostic** — OpenAI **`gpt-4o`** or Google **Gemini `gemini-2.5-flash`**, auto-detected from whichever key is set, via direct REST (native function-calling). No SDK — no version surprises. A single neutral message/tool format (`lib/llm/shared.ts`) is translated per provider by adapters.
- **Embeddings:** OpenAI **`text-embedding-3-small`** or Gemini **`gemini-embedding-001`** power semantic RAG; the vector index is cached to `.data/kb-index.json`.
- **Vision:** leaf-image disease detection uses the active provider's vision model (`gpt-4o` / `gemini-2.5-flash`).
- **Resilience:** the Gemini tool-response role auto-negotiates (`function`/`user`); on any LLM failure the deterministic engine takes over so the numbers still compute. The weather call **retries once** and caches the **last good forecast** per location — a mid-session network drop degrades to a clearly-labelled *cached* forecast, and only a cold failure with no cache falls back to seasonal norms (with an explicit caveat, never presented as live).

---

## 🎯 Tier coverage

### Tier 0 — Core (required) ✅ complete
| # | Capability | Where |
|---|---|---|
| 1 | Conversational intake (6 required fields, targeted follow-ups) | `agent/orchestrator`, `agent/prompts`, `agent/fallback` |
| 2 | Live weather grounding (real Open-Meteo values) | `weather/openMeteo`, tool `get_weather` |
| 3 | Crop recommendation (≥3 ranked, suitability/water/risk/profit) | `domain/cropRecommender` |
| 4 | Season plan (dated land-prep → harvest calendar) | `domain/seasonPlanner` |
| 5 | Financial projection (cost, yield, revenue, profit, ROI, break-even; inspectable) | `domain/financials` + tests |
| 6 | Explained reasoning (inputs named behind every recommendation) | throughout + system prompt |
| 7 | Knowledge base with RAG (public sources, retrieval feeds advice) | `data/knowledge`, `rag/retriever` |
| 8 | Visible agent trace (tool calls, params, raw returns) | `components/TracePanel`, NDJSON stream |

### Tier 1 — Advanced ✅ complete
- **Persistent memory** across sessions — `memory/store` (`.data/farms.json`).
- **Proactive, weather-triggered advice** — nitrogen-delay & irrigation-skip warnings from the live forecast (`seasonPlanner`, `fertilizer`).
- **Fertilizer & irrigation scheduler** — quantities, timing by growth stage, organic alternatives, cost (`domain/fertilizer`).
- **Pest & disease risk** — predicted from crop + stage + weather, IPM prevention/treatment + cost (`domain/pests`).
- **Scenario simulation** — "what if rainfall drops 30% / budget cut 40%?" returns changed numbers (`domain/scenario`).

### Tier 2 — Ambitious ✅ implemented
- **Plant disease detection from leaf images** — upload a photo → the vision model classifies the disease, and the result is **grounded against the KB via RAG** for cited treatment (`vision/diagnose`, **🔬 Leaf Scan** tab).
- **Bengali interaction (low-literacy accessibility)** — an EN / বাংলা toggle; in Bengali mode the agent replies entirely in Bangla (with Bengali numerals), and a deterministic extractor parses Bengali farm details + numerals (দোআঁশ→loamy, রবি→Rabi, ২ একর→2 acres) so the profile is captured reliably.
- **Marketplace / supplier comparison** — ranked by price, delivery, distance, rating (`domain/suppliers`, mock catalog).
- **Market price intelligence** — trend + sell-now/store/wait recommendation (`domain/market`).
- **bdapps CaaS payment** — full sandbox checkout, operator-balance deduction, receipt (see below).
- _Not attempted (deliberate scope control): voice interaction, live escrow._

---

## 💳 bdapps CaaS integration (worth 10%)

Implements the official **bdapps TAP / CaaS API** (`ROB-API-DGD v1.1.3`) in **sandbox/simulator mode** (which the brief explicitly permits). Faithful endpoints, field names and status codes:

| Step | Endpoint (mirrored at `/api/bdapps/...`) | Purpose |
|---|---|---|
| 1 | `POST /caas/balance/query` | Query operator balance |
| 2 | `POST /caas/list/pi` | Get payment instruments |
| 3 | `POST /subscription/otp/request` | Request OTP → `referenceNo` |
| 4 | `POST /subscription/otp/verify` | Verify OTP → `REGISTERED` |
| 5 | `POST /caas/direct/debit` | **Charge** → deducts balance, returns `internalTrxId`, `referenceId`, receipt |

- Success = `statusCode: "S1000"`. Real error codes handled: **`E1313`** (auth failed), **`E1325`** (invalid MSISDN format), **`E1326`** (insufficient balance), **`E1308`** (charging error), **`E1850/E1851/E1852`** (OTP invalid/expired/max-attempts). `subscriberId` is validated against the official `^01[3-9][0-9]{8}$` rule before any call.
- Holds a **real operator balance** (`.data/bdapps-state.json`) that is deducted on debit; direct-debit is **idempotent** by `externalTrxId`.
- **Credentials never touch the browser:** the whole flow runs server-side at `/api/bdapps/checkout` using env credentials. The **password is masked** in every logged request and the **OTP is masked** (delivered by SMS in production).
- Try it live in the **💳 bdapps Pay** tab — it shows the full request/response for each step, the balance deduction, and a printed receipt.
- **Same code path against the real gateway:** set `BDAPPS_MODE=live` with an application provisioned on developer.bdapps.com and the identical request bodies are POSTed to `https://developer.bdapps.com` instead of the simulator — checkout logic, step log and UI are unchanged, only the transport moves. Without real credentials `live` falls back to the simulator rather than pretending a live charge happened, and `/api/health` reports the mode that actually ran.

The AI agent can also drive the whole flow itself via the `bdapps_checkout` tool when a farmer asks to buy inputs.

---

## 🔌 Tools & APIs used

| Service | Type | Key required | Purpose |
|---|---|---|---|
| **Open-Meteo** (`api.open-meteo.com`) | Real external API | ❌ No | Live geocoding + 14-day forecast |
| **OpenAI** (`gpt-4o`) *or* **Gemini** (`gemini-2.5-flash`) | Real LLM API | ✅ one key | Agent reasoning + function-calling |
| **OpenAI vision** *or* **Gemini vision** | Real vision API | ✅ same key | Leaf-image disease detection |
| **`text-embedding-3-small`** *or* **`gemini-embedding-001`** | Real embeddings API | ✅ same key | Semantic RAG vectors |
| **bdapps CaaS** | Sandbox simulator | ❌ No | Payment checkout (faithful to the spec) |

---

## 🟢 Real vs. mock (as required by the brief)

| Data / capability | Status |
|---|---|
| Weather forecast (rainfall, temperature) | **REAL** — live Open-Meteo API |
| LLM reasoning & function-calling | **REAL** — OpenAI GPT-4o or Google Gemini |
| Leaf-image disease detection | **REAL** — vision model classification, KB-grounded treatment |
| RAG retrieval (BM25 + semantic embeddings) | **REAL** — over a curated corpus |
| **Fertilizer doses & split timings** | **REAL — extracted from the official BARC Fertilizer Recommendation Guide-2024** (downloaded during the event), with printed page numbers per crop. See `kb-sources/EXTRACTED-DATA.md` |
| **Crop yields** | **REAL — BBS Yearbook of Agricultural Statistics 2024, Table 2.1.1** (national averages 2023-24, kg/acre, page-cited) |
| **Sowing windows** | **REAL — BBS Yearbook 2024, §1.8 Crop Calendar** (pp. 24–25) |
| **Rice price** | **REAL — official 2026 Boro procurement price Tk 36/kg** (FPMU Fortnightly Foodgrain Outlook #465, 25 Jun 2026, via DAM) |
| Other crop prices | **Reference values from DAM market ranges** (labelled; verify at market.dam.gov.bd at sale time) |
| Per-acre production costs | **Team estimates** calibrated so benefit-cost ratios land in the Bangladesh smallholder range (BCR ≈ 1.4–2.0); labelled as estimates |
| Financial math | **REAL** — deterministic, inspectable, unit-tested |
| Market price history | **MOCK** — deterministic seeded series; the sell/store/wait **logic** is real |
| Supplier catalog | **MOCK** — seeded catalog; the ranking **logic** is real |
| bdapps CaaS payment | **SIMULATED** — faithful sandbox of the official API (no live operator charge) |
| Farm memory | **REAL** — persisted to disk across sessions |

---

## 📚 Knowledge base (RAG) — built from real government documents

Three official documents were **downloaded and ingested during the event** (PDFs in `kb-sources/`, full extraction log with page numbers in [`kb-sources/EXTRACTED-DATA.md`](kb-sources/EXTRACTED-DATA.md)):

1. **Fertilizer Recommendation Guide-2024** — BARC. Per-crop N-P-K-S doses and split-application timings, extracted from pp. 72–110.
2. **Yearbook of Agricultural Statistics 2024** — BBS. National yields (Table 2.1.1, pp. 41–44) and the official Crop Calendar (§1.8, pp. 24–25).
3. **Fortnightly Foodgrain Outlook #465 (25 Jun 2026)** — FPMU/Ministry of Food, prices via DAM. Official 2026 Boro procurement price.

The extracted values live in **`src/data/authoritative.ts` — a single source of truth** that generates *both* the RAG corpus text *and* the numbers used by the fertilizer scheduler, financial engine and season planner. Change a dose there and the retrieval index, the dashboard citation and the computed plan all change together — the knowledge base genuinely governs the outputs.

Retrieval is **hybrid**: BM25 lexical (always on, deterministic) blended with semantic embeddings, cached to `.data/kb-index.json`. Retrieved passages appear in the dashboard with publisher, year, page-bearing titles and source links, and per-card "Grounded in" citation chips sit beside the crop ranking, fertilizer schedule and pest advice. The remaining corpus (soil suitability, IPM, irrigation, post-harvest) is compiled from public SRDI/DAE/FAO guidance and labelled accordingly.

**Scope, stated plainly:** the retrieved knowledge grounds the *values* (fertilizer doses, sowing windows, yields) and the *explanation* behind every recommendation — each crop is retrieved for separately, so its citations are its own. The crop-*ranking* step itself is a transparent deterministic scorer (season/soil/water/climate/budget/profit/risk), not an LLM judgement, so it is inspectable and reproducible. RAG governs the numbers and the reasoning; the scorer decides the order.

---

## 🧪 Tests

`npm test` runs 26 unit tests (Node test runner via `tsx`):
- **Financial math** — cost lines sum to total; revenue = yield × price; profit = revenue − cost; ROI = profit/cost; break-even genuinely zeros out profit; area linearity; cost/price/yield factors; budget flagging.
- **Scenario** — deltas correctly signed (rain drop ↓ profit for water-hungry crops, price rise ↑ profit).
- **Season correctness** — Rabi crops sow in the winter window (not July); sowing rolls to next year once passed; seasonal climate norms.
- **Pipeline composition** — the full mandatory pipeline produces a coherent plan; Rabi never recommends monsoon rice; pulses get one urea dose; rice gets rice-specific stages.
- **Persistence race** — 16 concurrent artifact writes + messages all survive (proves the store mutex).
- **Crop-data integrity** — unique ids, positive costs/yields, season coverage.

The bdapps endpoints are additionally smoke-verifiable with `curl` (see the flow above).

---

## 📁 Project structure

```
src/
  app/
    page.tsx                 # main UI (chat + live trace + dashboard tabs)
    api/
      agent/route.ts         # streaming agent endpoint (NDJSON)
      farm/route.ts          # persistent farm memory
      health/route.ts        # capability banner
      bdapps/**              # faithful CaaS endpoints (+ state/reset)
  lib/
    agent/                   # orchestrator, tools, prompts, deterministic fallback
    llm/                     # provider-agnostic: shared (neutral types) + openai + gemini + provider router
    vision/diagnose.ts       # leaf-image disease detection (KB-grounded)
    weather/openMeteo.ts     # live weather + BD-aware geocoding
    rag/retriever.ts         # hybrid BM25 + semantic retrieval
    domain/                  # financials, recommender, planner, fertilizer, pests, scenario, market, suppliers, season, phenology
    bdapps/                  # CaaS simulator + checkout client
    memory/store.ts          # cross-session persistence
  components/                # Dashboard cards, TracePanel, BdappsPanel, Markdown
  data/                      # crops, suppliers, knowledge base
tests/                       # financial + scenario + crop-data unit tests
```

---

## 🎬 4-minute demo script

1. **Type the vague opener** (or click the suggestion). Watch the **profile fill 6/6** and the **Agent Trace** stack up 8 tool calls live.
2. **Open the dashboard** — live weather for the farm, ranked crops with reasons, dated calendar with a ⚠ nitrogen-delay warning tied to a real forecast rain day, the itemized financials with ROI & break-even, fertilizer schedule, pest risk.
3. **Open the Agent Trace tab**, expand `get_weather` and `compute_financials` — show the exact params sent and raw values returned. _"Every number is traceable to a real call."_
4. **Ask "What if rainfall drops 30%?"** — the numbers change, not the prose.
5. **Open the 🔬 Leaf Scan tab**, upload a diseased-leaf photo — the vision model names the disease with confidence and KB-grounded treatment.
6. **Open the 💳 bdapps Pay tab**, click *Pay* — walk through the 5 CaaS calls (S1000), the balance deduction, and the receipt.
7. **Refresh the page** — the farm is still remembered (persistent memory).

---

## 👥 Team httprity

Built during the 24-hour on-site final round. All application code written during the event; scaffolding via the Next.js toolchain. See the "Real vs. mock" table for exactly what is live versus generated.
