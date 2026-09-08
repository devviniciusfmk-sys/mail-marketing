import { NextResponse } from "next/server";

// Liveness endpoint used by docker/orchestration healthchecks.
export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({ status: "ok", service: "mail-marketing" });
}
