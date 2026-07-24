import { NextResponse } from "next/server";
import { directDebit } from "@/lib/bdapps/caasSimulator";

// POST /api/bdapps/caas/direct/debit — mirrors bdapps CaaS "Direct Debit" (charge).
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const result = await directDebit(body);
  return NextResponse.json(result);
}
