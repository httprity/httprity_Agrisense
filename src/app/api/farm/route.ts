import { NextResponse } from "next/server";
import { getFarm, listFarms, newFarmId, upsertFarm } from "@/lib/memory/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/farm            → list all remembered farms
// GET /api/farm?id=farm_x  → load one farm (profile, messages, artifacts)
export async function GET(req: Request) {
  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ farms: await listFarms() });
  }
  const rec = await getFarm(id);
  if (!rec) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json(rec);
}

// POST /api/farm  → create a new farm id (start a fresh session)
export async function POST() {
  const id = newFarmId();
  await upsertFarm(id, {});
  return NextResponse.json({ farmId: id });
}
