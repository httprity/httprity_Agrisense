# AgriSense AI — System Status & Handoff

**Team:** httprity · **Event:** Bdapps Agentic AI Hackathon, IUT 12th ICT Fest
**Project root:** `D:\httprity-AgriSense` · **Repo to push:** `httprity_Agrisense`
**Last updated:** 24 July 2026 · **Judging:** 25 July 2026, 10:00 (hard cutoff 09:00)

---

## 1. HOW TO RUN (read this first)

```
start-agrisense.cmd
```

That's it. The launcher: kills anything on port 3000 → builds the production bundle if missing → starts `next start` → warms up → opens the browser.

> ### ⚠️ THE #1 LANDMINE
> **Never run `npm run dev` before the demo.** Dev mode **overwrites the production `.next` build**, and running two servers at once corrupts `.next` and 404s the home page. If you accidentally run dev, just re-run `start-agrisense.cmd` — it detects the missing `BUILD_ID` and rebuilds.
>
> Force a clean rebuild: `start-agrisense.cmd --rebuild`

**Why production mode matters:** homepage loads in **0.06s** vs ~4s of dev compile lag. Also, bdapps fault-injection only works over HTTP in production (Next dev isolates route modules).

**Requirements:** Node 18+ · `npm install` done · `.env.local` contains `OPENAI_API_KEY` (already set; gitignored).

---

## 2. VERIFIED STATE (all confirmed by live runs on 24 Jul 2026)

| Check | Result |
|---|---|
| `npm run build` | ✅ Compiles clean |
| `npm test` | ✅ **29/29 pass** |
| Production homepage | ✅ HTTP 200 in **0.06s** |
| LLM | ✅ `openai:gpt-4o` |
| RAG | ✅ hybrid (BM25 + embeddings), **45 chunks / 12 docs** |
| Vision | ✅ available |
| Full agent run | ✅ **8 tools**, 0 errors |
| Leaf Scan | ✅ live gpt-4o → *"Cercospora leaf spot"*, 0.7 confidence, KB-grounded |
| bdapps checkout | ✅ 5 steps all `S1000`, balance deducted, receipt |
| bdapps retry | ✅ E1318 retried once, charged **once** (idempotent) |
| Bengali | ✅ full Bangla answer with Bengali numerals |

---

## 3. WHAT IT IS

An autonomous agricultural advisor for Bangladeshi smallholders. One vague message → the agent extracts the farm profile, calls live weather, retrieves grounded agronomy, ranks crops, and produces a dated season plan + costed financials + fertilizer schedule + pest risk — with every number traceable in a visible agent trace.

**Stack:** Next.js 14 (App Router) + TypeScript + Tailwind, single app. OpenAI `gpt-4o` (provider-agnostic — Gemini fallback built in). Open-Meteo weather (no key). File-based JSON persistence in `.data/`.

### Architecture map
```
src/
  app/
    page.tsx                   # UI: chat + live trace + dashboard tabs + EN/বাংলা toggle
    api/agent/route.ts         # streaming NDJSON agent endpoint
    api/farm|health|diagnose   # memory, capability banner, leaf vision
    api/bdapps/**              # CaaS endpoints + /checkout (server-side) + /fault (demo)
  lib/
    agent/
      orchestrator.ts          # ⭐ guaranteed pipeline + synthesis (the core)
      tools.ts                 # 12 tool definitions + dispatch
      extract.ts               # deterministic EN+BN profile extraction
      prompts.ts               # system prompt (+ Bengali directive)
      fallback.ts              # deterministic engine when no LLM key
    domain/                    # financials, cropRecommender, seasonPlanner,
                               # fertilizer, pests, scenario, season, phenology,
                               # market, suppliers
    llm/                       # shared (neutral types) + openai + gemini + provider
    rag/retriever.ts           # hybrid BM25 + embeddings, cached index
    bdapps/                    # caasSimulator + client (retry, masking)
    memory/store.ts            # mutex-protected cross-session persistence
    vision/diagnose.ts         # leaf disease detection
  data/
    authoritative.ts           # ⭐ SINGLE SOURCE OF TRUTH (see §4)
    crops.ts                   # crop table — numbers DERIVED from authoritative.ts
    knowledge.ts               # RAG corpus — text GENERATED from authoritative.ts
kb-sources/                    # downloaded government PDFs + EXTRACTED-DATA.md
tests/                         # 29 unit tests
start-agrisense.cmd            # demo launcher
```

### How the agent works (this is the key design)
1. **Deterministic pre-extraction** (EN + Bangla, incl. Bengali numerals) captures the profile.
2. If the profile is complete → the **mandatory pipeline runs in CODE**, in fixed order:
   `weather → retrieval → crop ranking → selected crop → plan + financials + fertilizer + pests`
3. The LLM then only gets **optional** tools (scenario / market / suppliers / payment).
4. A final **synthesis** call writes the farmer-facing answer over the computed results, pinned to one authoritative `selectedCropId`, with a post-synthesis consistency check.

**Why:** the LLM cannot skip, reorder, or contradict the judged criteria. Retrieval *always* precedes ranking.

---

## 4. DATA PROVENANCE — the strongest asset

Three **official government documents were downloaded and ingested during the event** (PDFs in `kb-sources/`, gitignored for size; full extraction log with page numbers in `kb-sources/EXTRACTED-DATA.md`):

| Document | Org | Used for |
|---|---|---|
| **Fertilizer Recommendation Guide-2024** | BARC | N-P-K-S doses + split timings, **pp. 72–110** |
| **Yearbook of Agricultural Statistics 2024** | BBS | Yields (Table 2.1.1, **pp. 41–44**), Crop Calendar (§1.8, **pp. 24–25**) |
| **Fortnightly Foodgrain Outlook #465** (25 Jun 2026) | FPMU/Ministry of Food (prices via DAM) | Official 2026 Boro procurement price **Tk 36/kg**, p.5 |

**`src/data/authoritative.ts` is a single source of truth** that generates *both* the RAG corpus text *and* the numbers used by every engine. Change a dose there → the knowledge base text, the retrieval index, the dashboard citation, and the computed plan **all change together**.

**Real vs mock (be honest about this):**
- REAL: weather, LLM, RAG retrieval, fertilizer doses, yields, sowing windows, rice price, financial math, memory, leaf vision.
- REFERENCE (labelled): non-rice crop prices (DAM market ranges).
- ESTIMATES (labelled): per-acre production costs, calibrated so BCR lands in the Bangladesh smallholder range (1.4–2.0).
- MOCK (labelled): market price *history* series, supplier catalog, bdapps (faithful sandbox simulator — explicitly permitted by the brief).

---

## 5. TIER COVERAGE

**Tier 0 — all 8 complete.** Conversational intake · live weather grounding · crop ranking (≥3 always) · dated season plan with sowing windows · itemized financials w/ ROI + break-even · explained reasoning · KB with RAG · visible agent trace.

**Tier 1 — complete.** Persistent cross-session memory · weather-triggered advice · fertilizer/irrigation scheduler · pest/disease risk · scenario simulation.

**Tier 2 — complete except voice.** Leaf-photo disease detection · marketplace/supplier comparison · market price intelligence · **bdapps CaaS payment** · **Bengali interaction**. *(Voice deliberately not built — scope control.)*

---

## 6. AUDIT ISSUES — FIXED vs OPEN

### ✅ Fixed (two adversarial audit rounds)
- Season calendar (was: Rabi sown in July) → real **sowing windows**, inside-window = sow today, UTC date-only (no Dhaka off-by-one).
- Pipeline not guaranteed → **code-forced**, retrieval always before ranking.
- Artifacts lost on refresh → **store mutex**, single awaited save (regression-tested).
- Duplicate trace React keys → run-ID-prefixed IDs.
- Crop/plan contradiction + four-way 100/100 ties → **non-saturating weighted score** (25/20/15/15/10/10/5) + deterministic tie-break + authoritative `selectedCropId`.
- **KB didn't govern numbers** → single source of truth (§4).
- **Indefensible ROIs (137–265%)** → recalibrated to BBS yields → **40–101%**, plus a conservative/base/optimistic band.
- Homepage-only citations → **page-level** citations rendering on cards.
- bdapps: creds in browser, OTP exposed, no PI abort, no retry → **all fixed**.
- Next.js 14.2.15 → **14.2.35**; dead `text-embedding-004` → `gemini-embedding-001`; Open-Meteo wind param.
- Sparse season (Kharif-2 had 1 crop, violating "≥3 ranked") → tops up with out-of-season crops, flagged *"NOT a typical X crop"*.

### ⚠️ Open / known limitations (say these honestly if asked)
- **No orchestrator/route/E2E tests** — 29 tests cover domain logic, not the HTTP layer.
- **No weather cache** — if Open-Meteo is unreachable, the plan degrades to seasonal norms (weather card missing). Never tested live.
- **Dashboard cards stay English** in Bangla mode (the chat answer is fully Bangla).
- **Non-rice prices are reference values**, not a live feed.
- **Costs are team estimates** (BCR-calibrated), not from a cost-of-production survey.
- bdapps is a **simulator**, not the real endpoint — even though a real bdapps app was registered (AgriSense, Robi keyword 21213). The brief permits this.

---

## 7. DEMO SCRIPT (4 minutes)

1. **Open with the Aman example** (first suggestion chip). Watch the profile fill 6/6 and the trace stack **8 tool calls**. → Sows **TODAY** because we're inside the Aman window; ranking says `(forecast)` — **live weather is actually driving it**. This is the strongest opener.
2. **Dashboard**: live Rangpur weather → ranked crops with "Grounded in" source chips → **conservative/base/optimistic profit band** → dated calendar with the sowing-window badge → fertilizer with the **FRG-2024 p.73** citation → pest risk.
3. **Agent Trace tab**: expand `get_weather` and `compute_financials` — show params sent and raw values returned. *"Every number is traceable to a real call."*
4. **Ask "What if rainfall drops 30%?"** → numbers change, labelled a sensitivity estimate.
5. **🔬 Leaf Scan**: upload a leaf photo → disease + treatment, KB-grounded.
6. **💳 bdapps Pay**: run checkout → 5 calls all `S1000`, balance deducted, receipt. *(Optional flex: inject a fault first — see below.)*
7. **Refresh the page** → farm still remembered. Flip to **বাংলা** for 20 seconds.

### Live failure demo (if a judge asks)
```bash
curl -X POST http://localhost:3000/api/bdapps/fault -H "Content-Type: application/json" -d "{\"op\":\"direct/debit\",\"code\":\"E1318\",\"times\":1}"
```
Then click Pay → the step shows **🔁 retried once after 400 ms backoff**, and the charge still happens exactly once. For a terminal failure, put 1000 kg in the cart → `E1326 Insufficient balance`, handled gracefully.

---

## 8. Q&A DEFENSE — the 6 questions that decide first place

**Q: "Does your RAG actually feed the numbers, or is it decoration?"**
> "Both the knowledge base text and the computation engines are generated from one record set — `authoritative.ts`. Change the urea dose there and the KB passage, the citation, and the fertilizer plan all change together. The *math* is deterministic by design; I don't want an LLM guessing fertilizer quantities. RAG grounds the reasoning and supplies the citations." *(Then open the trace.)*

**Q: "Defend your ROI."**
> "It's 41% for Aman — computed from the BBS 2024 national yield of 1,172 kg/acre and the official 2026 Boro procurement price. And we don't show a single number: the card shows conservative to optimistic, and the conservative case is a **loss**. Costs are our own estimates, calibrated to a benefit-cost ratio of 1.4–2.0."

**Q: "Show me where this number came from."**
> Point at the card: *"FRG-2024 (BARC), p.73: N 60, P 10, K 54, S 8 kg/ha."* The PDF is in `kb-sources/` — open it to that page.

**Q: "Is this an agent or just a workflow?"**
> "The mandatory pipeline is code-controlled *deliberately* — I won't let a model decide whether a judged criterion runs. The LLM does the open-ended work: extracting a farm profile from vague Bangla or English, deciding follow-up questions, choosing scenario/market/supplier/payment tools, and synthesising. Reliability where it matters, autonomy where it helps."

**Q: "What if OpenAI or the weather API dies?"**
> "Kill the key and the deterministic engine still produces the full plan — every number comes from the same tools. If Open-Meteo is unreachable, the plan falls back to labelled seasonal climate norms." *(Honest caveat: the weather-outage path hasn't been tested live.)*

**Q: "Why a simulator instead of the real bdapps API?"**
> "The brief explicitly permits sandbox/simulator mode. Ours mirrors the official ROB-API-DGD v1.1.3 spec exactly — same endpoints, field names and status codes, real balance deduction, idempotency by `externalTrxId`, retry on the spec's retry-able codes. I chose it over the live endpoint because venue networking and IP whitelisting shouldn't be able to break 10% of my score." *(We did register a real app: AgriSense, Robi keyword 21213.)*

---

## 9. WHAT'S LEFT

### Yours (only you can do these)
1. **PUSH TO GITHUB** — many files are uncommitted. A miss on the 09:00 cutoff scores zero. Push early, keep pushing. **Claude never commits; that's your call by design.**
   - Before pushing: `git status` → confirm **`.env.local` is NOT listed** (it's gitignored).
2. **Photograph real leaves** and run them through Leaf Scan yourself (the synthetic test passed, but see it work on a real photo).
3. **Rehearse the 4-min script with a timer, twice**, on the actual demo machine + venue Wi-Fi.
4. **Memorise §8.** The audit's conclusion: the code is top-1 capable; **Q&A decides it.**
5. Run `start-agrisense.cmd` **before** you're called up, and leave the tab open.

### Optional (ask Claude if time allows)
- Bengali localisation of dashboard card titles.
- Orchestrator/route tests or a Playwright E2E.
- Weather-cache fallback for venue Wi-Fi blips.
- Point bdapps at the real sandbox using the registered credentials.

---

## 10. QUICK REFERENCE

```bash
start-agrisense.cmd            # THE way to run it (production, single instance)
start-agrisense.cmd --rebuild  # force clean rebuild
npm test                       # 29 tests
npm run build                  # production build
```

- Health/capability JSON: `http://localhost:3000/api/health`
- Farm memory on disk: `.data/farms.json` · bdapps balance: `.data/bdapps-state.json`
- Reset bdapps balance: the **Reset balance** button on the Pay tab.
- Source PDFs + extraction log: `kb-sources/`
- Last adversarial audit score: **82/100** *(before the authoritative-KB, ROI-range, sparse-season and demo-hardening work above)*.
