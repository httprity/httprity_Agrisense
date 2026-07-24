import { NextResponse } from "next/server";
import { injectFault, clearFaults } from "@/lib/bdapps/caasSimulator";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// POST /api/bdapps/fault  { op: "direct/debit" | "list/pi", code: "E1318", times?: 1 }
// Demo/QA control: makes the next call of an operation return a specific status
// code so failure handling and retry behaviour can be demonstrated live.
// POST with { clear: true } to reset.
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  if (body.clear) {
    clearFaults();
    return NextResponse.json({ ok: true, cleared: true });
  }
  if (!body.op || !body.code) {
    return NextResponse.json({ error: "op and code are required" }, { status: 400 });
  }
  injectFault(String(body.op), String(body.code), Number(body.times) || 1);
  return NextResponse.json({ ok: true, injected: { op: body.op, code: body.code, times: Number(body.times) || 1 } });
}
