import { NextResponse } from "next/server";
import { diagnoseLeaf } from "@/lib/vision/diagnose";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// POST /api/diagnose  { imageBase64, mimeType }  → leaf disease diagnosis.
export async function POST(req: Request) {
  try {
    const { imageBase64, mimeType } = await req.json();
    if (!imageBase64 || typeof imageBase64 !== "string") {
      return NextResponse.json({ error: "imageBase64 is required" }, { status: 400 });
    }
    // Guard against oversized payloads (~8MB base64).
    if (imageBase64.length > 8_000_000) {
      return NextResponse.json({ error: "Image too large. Please use an image under ~5MB." }, { status: 413 });
    }
    const result = await diagnoseLeaf(imageBase64, mimeType || "image/jpeg");
    return NextResponse.json(result);
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || String(err) }, { status: 500 });
  }
}
