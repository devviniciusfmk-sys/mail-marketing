import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { recordEvent, requestMeta } from "@/lib/tracking";
import { env } from "@/lib/env";

// SCREEN 18 — Click redirect endpoint: GET /t/c/:send_token?url=... COMPLEX (endpoint).
// Logs a `click` event (best-effort) then 302-redirects to the *original* link.
// [token] = campaign_sends.send_token. No auth (token is the credential).
export const dynamic = "force-dynamic";

const appUrl = () => env.APP_URL.replace(/\/+$/, "");

/** True only for an absolute http:// or https:// URL. */
function isAbsoluteHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

/** Extract absolute http(s) hrefs from stored HTML — same shape rewriteLinksForClickTracking rewrites. */
function extractStoredLinks(html: string | null | undefined): string[] {
  if (!html) return [];
  const out: string[] = [];
  const re = /<a\b[^>]*\bhref=(["'])(https?:\/\/[^"']+)\1/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) out.push(m[2]);
  return out;
}

/**
 * F-301 / F-313 — closed open redirect.
 *
 * The redirect destination must come SOLELY from data stored in the DB for this
 * send; it is NEVER taken from the caller-supplied query string. Because this app
 * has no per-link token (the target only travels in `?url=`), the `?url=` value is
 * treated strictly as a *lookup key*: it may only SELECT one of this send's own
 * stored, trusted links — it can never introduce a new destination. A value that
 * does not exactly match a stored link (e.g. an injected `https://evil.example.com`)
 * resolves to `null` and is rejected with HTTP 400 — never redirected to.
 *
 * Trusted links = the http(s) hrefs stored in the campaign (and its wrapper
 * template) body, plus this contact's reconstructed unsubscribe URL — exactly the
 * links src/lib/render.ts embeds/appends and rewrites through this endpoint.
 */
async function resolveTrustedTarget(
  sendToken: string,
  requested: string | null,
): Promise<{ found: boolean; target: string | null }> {
  const send = await prisma.campaignSend.findUnique({
    where: { sendToken },
    select: {
      contact: { select: { unsubscribeToken: true } },
      campaign: {
        select: {
          bodyHtml: true,
          template: { select: { bodyHtml: true } },
        },
      },
    },
  });
  if (!send) return { found: false, target: null };

  // Build the allow-list of destinations actually stored/derived for THIS send.
  const trusted = new Set<string>();
  for (const link of extractStoredLinks(send.campaign.bodyHtml)) trusted.add(link);
  for (const link of extractStoredLinks(send.campaign.template?.bodyHtml)) trusted.add(link);
  trusted.add(`${appUrl()}/unsubscribe/${encodeURIComponent(send.contact.unsubscribeToken)}`);

  // The destination is the stored URL the caller-supplied key resolves to — or null.
  const target =
    requested && trusted.has(requested) && isAbsoluteHttpUrl(requested) ? requested : null;
  return { found: true, target };
}

export async function GET(
  req: Request,
  { params: pendingParams }: { params: Promise<{ token: string }> },
): Promise<NextResponse> {
  const params = await pendingParams;
  const url = new URL(req.url);
  // Caller-supplied — used ONLY as a lookup key, never trusted as a redirect target.
  const requested = url.searchParams.get("url");

  const { found, target } = await resolveTrustedTarget(params.token, requested);

  if (!found || !target) {
    // Unknown token, an injected/unrecognised target, or a stored target that is not
    // an absolute http(s) URL → 400, never a redirect (closes the open redirect).
    return new NextResponse("Invalid or unknown redirect target", { status: 400 });
  }

  // Legitimate click of one of this send's own links: record it (best-effort) and redirect.
  await recordEvent(params.token, "click", requestMeta(req), target);
  return NextResponse.redirect(target, 302);
}
