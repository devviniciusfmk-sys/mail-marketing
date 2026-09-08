import { NextResponse } from "next/server";
import { ONE_BY_ONE_GIF, recordEvent, requestMeta } from "@/lib/tracking";

// SCREEN 17 — Tracking pixel endpoint: GET /t/o/:send_token. COMPLEX (endpoint).
// Logs an `open` event (best-effort) then always returns the 1x1 GIF.
// [token] = campaign_sends.send_token. No auth (token is the credential).
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  { params: pendingParams }: { params: Promise<{ token: string }> },
): Promise<NextResponse> {
  const params = await pendingParams;
  await recordEvent(params.token, "open", requestMeta(req));

  return new NextResponse(ONE_BY_ONE_GIF, {
    status: 200,
    headers: {
      "Content-Type": "image/gif",
      "Content-Length": String(ONE_BY_ONE_GIF.length),
      "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
      Pragma: "no-cache",
      Expires: "0",
    },
  });
}
