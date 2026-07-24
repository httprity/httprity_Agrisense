import { NextResponse } from "next/server";
import { requestOtp } from "@/lib/bdapps/caasSimulator";

// POST /api/bdapps/subscription/otp/request — mirrors bdapps "Request OTP".
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const result = await requestOtp(body);
  return NextResponse.json(result);
}
