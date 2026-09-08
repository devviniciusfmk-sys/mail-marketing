// Send-queue worker. Drains campaign_sends (status='queued' AND next_attempt_at <=
// now()) at <= rate_per_minute, sends via the mailer, and handles retry/backoff +
// terminal transitions (contract flows §6). Runnable standalone via `npm run worker`,
// or driven one-shot in-process by the send API route.
// NOTE: `import "server-only"` was removed here — the package is not installed
// (missing dependency, flagged in handoff) and it crashes under tsx (`npm run worker`).
// This module is only ever imported server-side regardless.
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { sendMail } from "@/lib/mailer";
import { renderEmail, unsubscribeUrl } from "@/lib/render";
import { generateToken } from "@/lib/tokens";
import type { CampaignContentType } from "@/lib/enums";

const RETRY_BACKOFF_SECONDS = Number(env.SEND_RETRY_BACKOFF_SECONDS) || 60;

export type MaterializeResult = {
  campaignId: string;
  queued: number;
  skipped: number;
  total: number;
};

/**
 * Build the campaign_sends ledger for a campaign from its target lists, applying
 * the suppression rule, then transition the campaign into `sending`.
 * Idempotent per (campaign, contact) via the UNIQUE constraint.
 */
export async function materializeCampaignSends(campaignId: string): Promise<MaterializeResult> {
  const campaign = await prisma.campaign.findUnique({
    where: { id: campaignId },
    include: { campaignLists: true },
  });
  if (!campaign) throw new Error(`Campaign not found: ${campaignId}`);
  if (campaign.status === "sent") throw new Error("Campaign already sent.");

  const listIds = campaign.campaignLists.map((cl) => cl.listId);
  if (listIds.length === 0) throw new Error("Campaign has no target lists.");

  // Distinct contacts across all target lists (membership must be confirmed).
  const members = await prisma.listMember.findMany({
    where: { listId: { in: listIds }, status: "confirmed" },
    include: { contact: true },
  });

  const seen = new Set<string>();
  let queued = 0;
  let skipped = 0;

  for (const m of members) {
    const contact = m.contact;
    if (seen.has(contact.id)) continue;
    seen.add(contact.id);

    // Suppression rule (contract §2): unsubscribed/bounced contact => skipped.
    const suppressed =
      contact.status === "unsubscribed" || contact.status === "bounced"
        ? contact.status === "bounced"
          ? "contact bounced"
          : "contact unsubscribed"
        : null;

    try {
      await prisma.campaignSend.create({
        data: {
          campaignId: campaign.id,
          contactId: contact.id,
          email: contact.email,
          sendToken: generateToken(),
          status: suppressed ? "skipped" : "queued",
          skippedReason: suppressed,
          nextAttemptAt: suppressed ? null : new Date(),
        },
      });
      if (suppressed) skipped++;
      else queued++;
    } catch (err) {
      // Unique(campaign, contact) — already materialized; ignore duplicates.
      if (!(err instanceof Error && /Unique constraint|P2002/.test(err.message))) throw err;
    }
  }

  await prisma.campaign.update({
    where: { id: campaign.id },
    data: {
      status: "sending",
      startedAt: campaign.startedAt ?? new Date(),
    },
  });

  return { campaignId, queued, skipped, total: queued + skipped };
}

async function processSend(sendId: string): Promise<"sent" | "retry" | "failed"> {
  const send = await prisma.campaignSend.findUnique({
    where: { id: sendId },
    include: { campaign: { include: { template: true } }, contact: true },
  });
  if (!send) return "failed";

  // Claim the row.
  await prisma.campaignSend.update({
    where: { id: send.id },
    data: { status: "sending", attempts: { increment: 1 } },
  });

  const { campaign, contact } = send;
  const rendered = renderEmail(
    {
      subject: campaign.subject,
      bodyHtml: campaign.bodyHtml,
      bodyText: campaign.bodyText,
      templateHtml: campaign.template?.bodyHtml ?? null,
      contentType: campaign.contentType as CampaignContentType,
    },
    {
      name: contact.name ?? "",
      email: contact.email,
      unsubscribeUrl: unsubscribeUrl(contact.unsubscribeToken),
      sendToken: send.sendToken,
      trackOpens: campaign.trackOpens,
      trackClicks: campaign.trackClicks,
    },
  );

  const result = await sendMail({
    to: send.email,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    fromName: campaign.fromName,
    fromEmail: campaign.fromEmail,
  });

  if (result.ok) {
    await prisma.$transaction([
      prisma.campaignSend.update({
        where: { id: send.id },
        data: { status: "sent", sentAt: new Date(), lastError: null, nextAttemptAt: null },
      }),
      prisma.campaign.update({
        where: { id: campaign.id },
        data: { sentCount: { increment: 1 } },
      }),
    ]);
    return "sent";
  }

  // Failure: retry with exponential backoff or terminal fail.
  const attempts = send.attempts + 1;
  if (attempts >= send.maxAttempts) {
    await prisma.$transaction([
      prisma.campaignSend.update({
        where: { id: send.id },
        data: { status: "failed", lastError: result.error, nextAttemptAt: null },
      }),
      prisma.campaign.update({
        where: { id: campaign.id },
        data: { failCount: { increment: 1 } },
      }),
    ]);
    return "failed";
  }

  const backoffMs = RETRY_BACKOFF_SECONDS * 1000 * Math.pow(2, attempts - 1);
  await prisma.campaignSend.update({
    where: { id: send.id },
    data: {
      status: "queued",
      lastError: result.error,
      nextAttemptAt: new Date(Date.now() + backoffMs),
    },
  });
  return "retry";
}

/**
 * Promote `scheduled` campaigns whose scheduledAt has arrived into `sending` by
 * materializing their sends (flow 5, scheduler firing). Idempotent.
 */
export async function promoteDueScheduledCampaigns(): Promise<number> {
  const due = await prisma.campaign.findMany({
    where: { status: "scheduled", scheduledAt: { lte: new Date() } },
    select: { id: true },
  });
  let promoted = 0;
  for (const c of due) {
    try {
      await materializeCampaignSends(c.id);
      promoted++;
    } catch (err) {
      console.error(`[queue] failed to promote scheduled campaign ${c.id}:`, err);
    }
  }
  return promoted;
}

/** Finalize any `sending` campaign that has no remaining queued/sending rows. */
export async function finalizeCompletedCampaigns(): Promise<void> {
  const sending = await prisma.campaign.findMany({ where: { status: "sending" }, select: { id: true } });
  for (const c of sending) {
    const pending = await prisma.campaignSend.count({
      where: { campaignId: c.id, status: { in: ["queued", "sending"] } },
    });
    if (pending === 0) {
      await prisma.campaign.update({
        where: { id: c.id },
        data: { status: "sent", finishedAt: new Date() },
      });
    }
  }
}

export type DrainResult = { picked: number; sent: number; retried: number; failed: number };

/**
 * Process up to `limit` due sends for campaigns currently `sending` (default: the
 * per-minute rate). Respects pause: skips campaigns not in `sending`.
 */
export async function drainOnce(limit = Number(env.SEND_RATE_PER_MINUTE) || 60): Promise<DrainResult> {
  const due = await prisma.campaignSend.findMany({
    where: {
      status: "queued",
      nextAttemptAt: { lte: new Date() },
      campaign: { status: "sending" },
    },
    orderBy: { nextAttemptAt: "asc" },
    take: Math.max(1, limit),
    select: { id: true },
  });

  const res: DrainResult = { picked: due.length, sent: 0, retried: 0, failed: 0 };
  for (const s of due) {
    const outcome = await processSend(s.id);
    if (outcome === "sent") res.sent++;
    else if (outcome === "retry") res.retried++;
    else res.failed++;
  }

  await finalizeCompletedCampaigns();
  return res;
}

let running = false;

/**
 * Long-running worker loop. Each tick drains up to rate/minute due sends, then
 * sleeps so throughput stays under the configured rate.
 */
export async function startWorker(): Promise<void> {
  if (running) return;
  running = true;
  const ratePerMinute = Number(env.SEND_RATE_PER_MINUTE) || 60;
  const tickMs = 5000; // 12 ticks/minute
  const perTick = Math.max(1, Math.ceil(ratePerMinute / (60000 / tickMs)));

  console.log(`[queue] worker started — rate ${ratePerMinute}/min (~${perTick}/tick, ${tickMs}ms)`);

  // eslint-disable-next-line no-constant-condition
  while (running) {
    try {
      await promoteDueScheduledCampaigns();
      const r = await drainOnce(perTick);
      if (r.picked > 0) {
        console.log(`[queue] picked=${r.picked} sent=${r.sent} retried=${r.retried} failed=${r.failed}`);
      }
    } catch (err) {
      console.error("[queue] drain error:", err);
    }
    await new Promise((res) => setTimeout(res, tickMs));
  }
}

export function stopWorker(): void {
  running = false;
}

// Allow `node --loader tsx src/lib/queue.ts` to boot the worker directly.
if (process.argv[1] && process.argv[1].endsWith("queue.ts")) {
  startWorker().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
