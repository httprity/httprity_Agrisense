import { NextResponse } from "next/server";
import { listPaymentInstruments } from "@/lib/bdapps/caasSimulator";

// POST /api/bdapps/caas/list/pi — mirrors bdapps CaaS "Get Payment Instrument List".
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const result = await listPaymentInstruments(body);
  return NextResponse.json(result);
}
