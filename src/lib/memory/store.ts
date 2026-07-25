import type { FarmProfile, ChatMessage } from "@/lib/types";
import { readJson, writeJson } from "@/lib/util/dataStore";

// ─────────────────────────────────────────────────────────────────────────────
// Persistent memory (Tier 1). Stores each farm's profile, conversation history
// and last computed artifacts on disk, keyed by farmId, so the agent remembers
// the farm ACROSS sessions — the farmer never repeats themselves.
// ─────────────────────────────────────────────────────────────────────────────

const FILE = "farms.json";

export interface FarmMemory {
  profile: FarmProfile;
  messages: ChatMessage[];
  artifacts?: Record<string, unknown>; // last weather/recommendations/plan/financials
  createdAt: string;
  updatedAt: string;
}

type Store = Record<string, FarmMemory>;

async function load(): Promise<Store> {
  return readJson<Store>(FILE, {});
}
async function persist(store: Store): Promise<void> {
  await writeJson(FILE, store);
}

// Serialize every read-modify-write on the store behind a single mutex so
// concurrent tool calls (which each load → modify → save) can never overwrite
// one another's changes. This is the fix for the lost-artifact race.
let lockChain: Promise<unknown> = Promise.resolve();
function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = lockChain.then(fn, fn);
  lockChain = run.then(
    () => {},
    () => {},
  );
  return run;
}

export function newFarmId(): string {
  return "farm_" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export async function getFarm(farmId: string): Promise<FarmMemory | null> {
  const store = await load();
  return store[farmId] ?? null;
}

export async function listFarms(): Promise<{ id: string; profile: FarmProfile; updatedAt: string }[]> {
  const store = await load();
  return Object.entries(store)
    .map(([id, m]) => ({ id, profile: m.profile, updatedAt: m.updatedAt }))
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
}

export async function upsertFarm(
  farmId: string,
  patch: Partial<FarmProfile>,
): Promise<FarmMemory> {
  return withLock(async () => {
    const store = await load();
    const now = new Date().toISOString();
    const existing = store[farmId];
    if (existing) {
      existing.profile = { ...existing.profile, ...patch, id: farmId, updatedAt: now };
      existing.updatedAt = now;
      await persist(store);
      return existing;
    }
    const created: FarmMemory = {
      profile: { id: farmId, createdAt: now, updatedAt: now, ...patch },
      messages: [],
      artifacts: {},
      createdAt: now,
      updatedAt: now,
    };
    store[farmId] = created;
    await persist(store);
    return created;
  });
}

export async function appendMessages(farmId: string, msgs: ChatMessage[]): Promise<void> {
  return withLock(async () => {
    const store = await load();
    const rec = store[farmId];
    if (!rec) return;
    rec.messages.push(...msgs);
    // keep the last 40 turns to bound growth
    if (rec.messages.length > 40) rec.messages = rec.messages.slice(-40);
    rec.updatedAt = new Date().toISOString();
    await persist(store);
  });
}

export async function saveArtifacts(farmId: string, artifacts: Record<string, unknown>): Promise<void> {
  return withLock(async () => {
    const store = await load();
    const rec = store[farmId];
    if (!rec) return;
    rec.artifacts = { ...(rec.artifacts || {}), ...artifacts };
    rec.updatedAt = new Date().toISOString();
    await persist(store);
  });
}

export async function getHistory(farmId: string): Promise<ChatMessage[]> {
  const rec = await getFarm(farmId);
  return rec?.messages ?? [];
}

export async function deleteFarm(farmId: string): Promise<void> {
  return withLock(async () => {
    const store = await load();
    if (store[farmId]) {
      delete store[farmId];
      await persist(store);
    }
  });
}
