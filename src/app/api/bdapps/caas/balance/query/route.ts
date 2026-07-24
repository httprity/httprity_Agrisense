import { NextResponse } from "next/server";
import { queryBalance } from "@/lib/bdapps/caasSimulator";

// POST /api/bdapps/caas/balance/query — mirrors bdapps CaaS "Query Balance".
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const result = await queryBalance(body);
  return NextResponse.json(result);
}
