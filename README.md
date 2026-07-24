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
- **Embeddings:** OpenAI **`text-embedding-3-small`** or Gemini **`text-embedding-004`** power semantic RAG; the vector index is cached to `.data/kb-index.json`.
- **Vision:** leaf-image disease detection uses the active provider's vision model (`gpt-4o` / `gemini-2.5-flash`).
- **Resilience:** the Gemini tool-response role auto-negotiates (`function`/`user`); on any LLM failure the deterministic engine takes over so the numbers still compute.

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
- **Marketplace / supplier comparison** — ranked by price, delivery, distance, rating (`domain/suppliers`, mock catalog).
- **Market price intelligence** — trend + sell-now/store/wait recommendation (`domain/market`).
- **bdapps CaaS payment** — full sandbox checkout, operator-balance deduction, receipt (see below).
- _Not attempted (deliberate scope control): Bengali/voice interaction, live escrow._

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

- Success = `statusCode: "S1000"`. Real error codes handled: **`E1313`** (auth failed), **`E1326`** (insufficient balance), **`E1308`** (charging error), **`E1850/E1851/E1852`** (OTP invalid/expired/max-attempts).
- Holds a **real operator balance** (`.data/bdapps-state.json`) that is deducted on debit; direct-debit is **idempotent** by `externalTrxId`.
- Try it live in the **💳 bdapps Pay** tab — it runs each endpoint and shows the full request/response for each, plus a printed receipt. Passwords are masked in the displayed requests.

The AI agent can also drive the whole flow itself via the `bdapps_checkout` tool when a farmer asks to buy inputs.

---

## 🔌 Tools & APIs used

| Service | Type | Key required | Purpose |
|---|---|---|---|
| **Open-Meteo** (`api.open-meteo.com`) | Real external API | ❌ No | Live geocoding + 14-day forecast |
| **OpenAI** (`gpt-4o`) *or* **Gemini** (`gemini-2.5-flash`) | Real LLM API | ✅ one key | Agent reasoning + function-calling |
| **OpenAI vision** *or* **Gemini vision** | Real vision API | ✅ same key | Leaf-image disease detection |
| **`text-embedding-3-small`** *or* **`text-embedding-004`** | Real embeddings API | ✅ same key | Semantic RAG vectors |
| **bdapps CaaS** | Sandbox simulator | ❌ No | Payment checkout (faithful to the spec) |

---

## 🟢 Real vs. mock (as required by the brief)

| Data / capability | Status |
|---|---|
| Weather forecast (rainfall, temperature) | **REAL** — live Open-Meteo API |
| LLM reasoning & function-calling | **REAL** — OpenAI GPT-4o or Google Gemini |
| Leaf-image disease detection | **REAL** — vision model classification, KB-grounded treatment |
| RAG retrieval (BM25 + semantic embeddings) | **REAL** — over a curated corpus |
| Knowledge-base **content** | **REAL, compiled from public sources** (BARI FRG 2018, BRRI, DAE, BADC, FAO), paraphrased into the corpus in `src/data/knowledge.ts` |
| Crop agronomy, costs, yields, prices | **Curated reference values** from Bangladesh extension data; internally consistent and test-verified. Treat as realistic defaults, not a live feed. |
| Financial math | **REAL** — deterministic, inspectable, unit-tested |
| Market price history | **MOCK** — deterministic seeded series; the sell/store/wait **logic** is real |
| Supplier catalog | **MOCK** — seeded catalog; the ranking **logic** is real |
| bdapps CaaS payment | **SIMULATED** — faithful sandbox of the official API (no live operator charge) |
| Farm memory | **REAL** — persisted to disk across sessions |

---

## 📚 Knowledge base (RAG)

12 documents compiled from public Bangladesh agronomic references, chunked into ~30 passages and retrieved with a **hybrid** ranker: **BM25 lexical** (always on, deterministic) blended with **Gemini semantic embeddings** (when a key is set), cached to `.data/kb-index.json`. Retrieved passages are shown in the dashboard with their source and score, and the agent grounds crop/fertilizer/season/pest advice in them.

Topics: cropping seasons, soil suitability, fertilizer recommendation & splitting, rice/wheat/maize/potato/pulses guides, irrigation & water management, IPM, farm economics, post-harvest & marketing.

---

## 🧪 Tests

`npm test` runs unit tests (Node test runner via `tsx`) covering the scored **financial math**:
- cost lines sum to total; revenue = yield × price; profit = revenue − cost; ROI = profit/cost.
- break-even yield/price genuinely zero out profit.
- linearity in area; correct response to cost/price/yield factors; budget flagging.
- scenario deltas are correctly signed (rain drop ↓ profit for water-hungry crops, price rise ↑ profit).
- crop-data integrity (unique ids, positive costs/yields, season coverage).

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
    domain/                  # financials, recommender, planner, fertilizer, pests, scenario, market, suppliers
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
