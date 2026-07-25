import { NextResponse } from "next/server";
import { runCheckout } from "@/lib/bdapps/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// POST /api/bdapps/checkout  { items, subscriberId? }
// Runs the full CaaS flow SERVER-SIDE using the app credentials from env, so the
// applicationId/password never live in the browser. Returns the step-by-step
// request/response log (passwords + OTP masked) and the receipt.
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const items = Array.isArray(body.items) ? body.items : [];
  if (items.length === 0) {
    return NextResponse.json({ success: false, error: "No items to purchase." }, { status: 400 });
  }
  // `otp` is only used in live mode, where the code arrives by SMS instead of
  // being delivered internally by the simulator.
  const result = await runCheckout({ items, subscriberId: body.subscriberId, otp: body.otp });
  return NextResponse.json(result);
}
