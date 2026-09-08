// Public tracking helpers: resolve a send_token and append open/click events.
// Used by /t/o/[token] and /t/c/[token]. No auth — the opaque send_token is the
// only credential (contract §0). Best-effort: a bad/unknown token is a silent no-op
// so the pixel/redirect still behave correctly for the recipient.
import { prisma } from "@/lib/db";
import type { EventType } from "@/lib/enums";

// A transparent 1x1 GIF (43 bytes).
export const ONE_BY_ONE_GIF = Buffer.from(
  "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
  "base64",
);

type ReqMeta = { userAgent?: string | null; ip?: string | null };

export function requestMeta(req: Request): ReqMeta {
  const h = req.headers;
  const ip =
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    h.get("x-real-ip") ||
    null;
  return { userAgent: h.get("user-agent"), ip };
}

/**
 * Record an open/click event for a send_token. Returns the resolved send (for the
 * click redirect to validate) or null when the token is unknown. Never throws.
 */
export async function recordEvent(
  sendToken: string,
  type: EventType,
  meta: ReqMeta,
  url?: string | null,
): Promise<{ found: boolean }> {
  try {
    const send = await prisma.campaignSend.findUnique({
      where: { sendToken },
      select: { id: true, campaignId: true, contactId: true },
    });
    if (!send) return { found: false };

    await prisma.event.create({
      data: {
        campaignSendId: send.id,
        campaignId: send.campaignId,
        contactId: send.contactId,
        type,
        url: type === "click" ? url ?? null : null,
        userAgent: meta.userAgent ?? null,
        ip: meta.ip ?? null,
      },
    });
    return { found: true };
  } catch (err) {
    console.error("[tracking] failed to record", type, "event:", err);
    return { found: false };
  }
}
