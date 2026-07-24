import { NextResponse } from "next/server";
import { verifyOtp } from "@/lib/bdapps/caasSimulator";

// POST /api/bdapps/subscription/otp/verify — mirrors bdapps "Verify OTP".
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const result = await verifyOtp(body);
  return NextResponse.json(result);
}
