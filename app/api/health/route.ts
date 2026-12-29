import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// Connectivity check only: no paid model call or user quota is consumed.
export function GET() {
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
