import type { KbChunk, RetrievalHit, Citation } from "@/lib/types";
import { KB_DOCS, DOC_META } from "@/data/knowledge";
import { embedProviderInfo, llmEmbed } from "@/lib/llm/provider";
import { readJson, writeJson } from "@/lib/util/dataStore";

// ─────────────────────────────────────────────────────────────────────────────
// Hybrid RAG retriever.
//   • Lexical: BM25 over chunked KB docs (always available, deterministic).
//   • Semantic: Gemini text-embedding-004 + cosine similarity (when a key is set).
//   • Hybrid: normalized blend of both, so retrieval is strong AND resilient —
//     if embeddings are unavailable it degrades gracefully to pure BM25.
// The vector index is cached on disk (.data/kb-index.json) so it's built once.
// ─────────────────────────────────────────────────────────────────────────────

const CACHE_FILE = "kb-index.json";
const STOPWORDS = new Set(
  "the a an and or of to in for on is are be with at by as from that this it its into than then so not no can will should may over under about their they you your our we he she his her".split(
    " ",
  ),
);

// ── Chunking ─────────────────────────────────────────────────────────────────
function chunkDocs(): KbChunk[] {
  const chunks: KbChunk[] = [];
  for (const doc of KB_DOCS) {
    const sentences = doc.text.split(/(?<=[.!?])\s+/);
    let buf: string[] = [];
    let len = 0;
    let idx = 0;
    const meta = DOC_META[doc.id];
    const flush = () => {
      if (buf.length === 0) return;
      const text = buf.join(" ").trim();
      chunks.push({
        id: `${doc.id}#${idx++}`,
        docId: doc.id,
        title: doc.title,
        source: doc.source,
        publisher: meta?.publisher,
        year: meta?.year,
        url: meta?.url,
        text,
        tokens: tokenize(text).length,
      });
      buf = [];
      len = 0;
    };
    for (const s of sentences) {
      buf.push(s);
      len += s.length;
      if (len >= 320) flush();
    }
    flush();
  }
  return chunks;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9%°\s-]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t));
}

// ── BM25 index ───────────────────────────────────────────────────────────────
interface Bm25 {
  chunks: KbChunk[];
  docTokens: string[][];
  df: Map<string, number>;
  avgLen: number;
  N: number;
}

function buildBm25(chunks: KbChunk[]): Bm25 {
  const docTokens = chunks.map((c) => tokenize(c.text + " " + c.title));
  const df = new Map<string, number>();
  for (const toks of docTokens) {
    for (const t of new Set(toks)) df.set(t, (df.get(t) ?? 0) + 1);
  }
  const avgLen = docTokens.reduce((s, t) => s + t.length, 0) / Math.max(1, docTokens.length);
  return { chunks, docTokens, df, avgLen, N: chunks.length };
}

function bm25Scores(bm: Bm25, query: string): number[] {
  const q = tokenize(query);
  const k1 = 1.5;
  const b = 0.75;
  return bm.docTokens.map((toks) => {
    const len = toks.length;
    const tf = new Map<string, number>();
    for (const t of toks) tf.set(t, (tf.get(t) ?? 0) + 1);
    let score = 0;
    for (const term of q) {
      const f = tf.get(term);
      if (!f) continue;
      const n = bm.df.get(term) ?? 0;
      const idf = Math.log(1 + (bm.N - n + 0.5) / (n + 0.5));
      score += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * len) / bm.avgLen)));
    }
    return score;
  });
}

// ── Semantic index (cached) ──────────────────────────────────────────────────
interface CachedIndex {
  model: string;
  signature: string;
  vectors: number[][];
}

let INDEX: {
  bm: Bm25;
  vectors: number[][] | null;
  semantic: boolean;
} | null = null;

function signature(chunks: KbChunk[]): string {
  let h = 5381;
  const s = chunks.map((c) => c.id + ":" + c.text.length).join("|");
  for (let i = 0; i < s.length; i++) h = (h * 33) ^ s.charCodeAt(i);
  return (h >>> 0).toString(16) + ":" + chunks.length;
}

export async function ensureIndex(): Promise<void> {
  if (INDEX) return;
  const chunks = chunkDocs();
  const bm = buildBm25(chunks);
  let vectors: number[][] | null = null;
  let semantic = false;

  const embedInfo = embedProviderInfo();
  const model = embedInfo.model || "none";
  const sig = signature(chunks);

  if (embedInfo.available) {
    // Try cache first.
    const cached = await readJson<CachedIndex | null>(CACHE_FILE, null);
    if (cached && cached.signature === sig && cached.model === model && cached.vectors?.length === chunks.length) {
      vectors = cached.vectors;
      semantic = true;
    } else {
      try {
        vectors = await llmEmbed(chunks.map((c) => `${c.title}. ${c.text}`));
        if (vectors.length === chunks.length && vectors.every((v) => v && v.length)) {
          semantic = true;
          await writeJson(CACHE_FILE, { model, signature: sig, vectors } satisfies CachedIndex);
        } else {
          vectors = null;
        }
      } catch {
        vectors = null; // graceful fallback to BM25-only
        semantic = false;
      }
    }
  }

  INDEX = { bm, vectors, semantic };
}

function cosine(a: number[], b: number[]): number {
  let dot = 0,
    na = 0,
    nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
}

function normalize(scores: number[]): number[] {
  const max = Math.max(0, ...scores);
  if (max <= 0) return scores.map(() => 0);
  return scores.map((s) => Math.max(0, s) / max);
}

export interface RetrieveResult {
  hits: RetrievalHit[];
  mode: "hybrid" | "lexical";
}

/** Retrieve the top-k grounded chunks for a query. */
export async function retrieve(query: string, k = 4): Promise<RetrieveResult> {
  await ensureIndex();
  const { bm, vectors, semantic } = INDEX!;

  const lexRaw = bm25Scores(bm, query);
  const lex = normalize(lexRaw);

  let sem = lex.map(() => 0);
  let usedSemantic = false;
  if (semantic && vectors) {
    try {
      const [qv] = await llmEmbed([query]);
      if (qv && qv.length) {
        const semRaw = vectors.map((v) => cosine(qv, v));
        sem = normalize(semRaw);
        usedSemantic = true;
      }
    } catch {
      usedSemantic = false;
    }
  }

  const combined = bm.chunks.map((chunk, i) => {
    const semanticScore = sem[i];
    const lexicalScore = lex[i];
    const score = usedSemantic ? 0.55 * semanticScore + 0.45 * lexicalScore : lexicalScore;
    return { chunk, score, lexicalScore, semanticScore };
  });

  combined.sort((a, b) => b.score - a.score);
  const hits = combined.filter((h) => h.score > 0.01).slice(0, k);
  return { hits, mode: usedSemantic ? "hybrid" : "lexical" };
}

/** Convert a retrieval hit into a real, attributable citation. */
export function hitToCitation(h: RetrievalHit): Citation {
  return {
    title: h.chunk.title,
    source: h.chunk.source,
    publisher: h.chunk.publisher,
    year: h.chunk.year,
    url: h.chunk.url,
    snippet: h.chunk.text.length > 220 ? h.chunk.text.slice(0, 217) + "…" : h.chunk.text,
  };
}

/** Retrieve the top-k passages for a query as attributable citations. */
export async function retrieveCitations(query: string, k = 3): Promise<Citation[]> {
  const { hits } = await retrieve(query, k);
  // De-duplicate by document so citations point to distinct sources.
  const seen = new Set<string>();
  const out: Citation[] = [];
  for (const h of hits) {
    if (seen.has(h.chunk.docId)) continue;
    seen.add(h.chunk.docId);
    out.push(hitToCitation(h));
  }
  return out;
}

/** Diagnostics for the UI / health checks. */
export async function ragStatus(): Promise<{ chunks: number; docs: number; semantic: boolean }> {
  await ensureIndex();
  return { chunks: INDEX!.bm.chunks.length, docs: KB_DOCS.length, semantic: INDEX!.semantic };
}
