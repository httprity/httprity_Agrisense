import { NextResponse } from "next/server";
import { getSimState, resetSim } from "@/lib/bdapps/caasSimulator";

// GET  /api/bdapps/state — inspect operator balance + recent transactions.
export async function GET() {
  return NextResponse.json(await getSimState());
}

// POST /api/bdapps/state — reset the simulator (demo convenience).
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const sub = await resetSim(typeof body.balanceBdt === "number" ? body.balanceBdt : 5000);
  return NextResponse.json({ ok: true, subscriber: sub });
}
