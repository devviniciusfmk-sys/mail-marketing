// Send-queue worker. Drains campaign_sends (status='queued' AND next_attempt_at <=
// now()) at <= rate_per_minute, sends via the mailer, and handles retry/backoff +
// terminal transitions (contract flows §6). Runnable standalone via `npm run worker`,
// or driven one-shot in-process by the send API route.
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { sendMail, getActiveSmtpSetting } from "@/lib/mailer";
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
          maxAttempts: Math.max(1, Number(env.SEND_MAX_ATTEMPTS) || 3),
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

const AUTH_REPLY_CODES = new Set([530, 534, 535, 538]);
const SENDER_STATUS = new Set(["5.1.7", "5.1.8"]);

function enhancedStatus(response: string | undefined): string | undefined {
  return /^\d{3}[ -](\d\.\d{1,3}\.\d{1,3})\b/.exec(response ?? "")?.[1];
}

// 5.7.1 is shared by content blocks and sender blocks. The refusal counts only
// when the sender is the thing refused, in that same clause. "Sender address
// blocked" counts. "Sender accepted, recipient rejected" does not, and the
// word sender inside an email address does not.
const SENDER_REFUSAL_WORD = "(?:rejected|refused|denied|blocked|not authorized|unauthori[sz]ed)";
const SENDER_IS_REFUSED = new RegExp(
  "\\bsenders?\\b(?:'s)?" +
    "(?:\\s+(?:e-?mail|mailbox|address|domain|mail))?" +
    "\\s+(?:(?:is|was|has been|been)\\s+)?" +
    SENDER_REFUSAL_WORD + "\\b",
  "i",
);
const REFUSED_SENDER = new RegExp("\\b" + SENDER_REFUSAL_WORD + "\\s+senders?\\b", "i");
// These name the account, including on DATA. "is not allowed" still names the
// account. SendAsDenied stays a token when the provider glues Exception to it.
// A refusal tied to one recipient is matched separately and does not pause.
const ACCOUNT_SENDER_REFUSAL = [
  /\bsenders?\b(?:'s)?(?:\s+(?:e-?mail|mailbox|address|domain|mail))?\s+verif(?:y|ication)\s+failed\b/i,
  /\bsenders?\b(?:'s)?(?:\s+(?:e-?mail|mailbox|address|domain|mail))?\s+(?:(?:is|was|has been|been)\s+)?not\s+allowed\b/i,
  /\bSendAsDenied/,
  /\bnot\s+allowed\s+to\s+send\s+as\b/i,
  /\bpermissions?\s+to\s+send\s+as\b/i,
];

function withoutMailboxAddresses(response: string): string {
  return response.replace(/<?[^\s<>@]+@[^\s<>]+>?/g, " ");
}

function explicitSenderRefusal(response: string | undefined): boolean {
  const clauses = withoutMailboxAddresses(response ?? "").split(/\s*[,;:]\s*/);
  return clauses.some((clause) => SENDER_IS_REFUSED.test(clause) || REFUSED_SENDER.test(clause));
}

function accountSenderRefusal(response: string | undefined): boolean {
  const text = withoutMailboxAddresses(response ?? "");
  return ACCOUNT_SENDER_REFUSAL.some((pattern) => pattern.test(text));
}

// The provider refused this recipient, not the sending account. "to this
// recipient", "by recipient policy" and "recipient's block list" are that
// send only. "Recipient address rejected" does not match.
function recipientScopedRefusal(response: string | undefined): boolean {
  const text = withoutMailboxAddresses(response ?? "");
  return /\bto\s+(?:this\s+)?recipients?\b/i.test(text)
    || /\bby\s+(?:this\s+)?recipients?\b/i.test(text)
    || /\brecipients?'(?:s)?\b/i.test(text)
    || /\brecipient\s+polic(?:y|ies)\b/i.test(text);
}

// The sending identity is not verified at the provider. SES uses one sentence
// for the sender and for a sandbox recipient: pause only when a listed address
// is not this recipient alone.
function unverifiedSender(response: string | undefined, recipient?: string): boolean {
  const text = withoutMailboxAddresses(response ?? "");
  if (/\bsender you used is not valid\b/i.test(text)) return true;
  if (/\bdoes not match a verified sender identity\b/i.test(text)) return true;
  if (!/\bemail address is not verified\b/i.test(text)) return false;
  const listed = [...(response ?? "").matchAll(/<?([^\s<>@]+@[^\s<>]+)>?/g)]
    .map((match) => match[1].toLowerCase());
  const to = (recipient ?? "").toLowerCase();
  if (to && listed.length > 0 && listed.every((address) => address === to)) return false;
  return true;
}

// Nodemailer refuses AUTH locally when the saved user has no password.
function missingCredentials(result: { error?: string; command?: string }): boolean {
  return result.command === "API" &&
    /^Missing credentials for "[A-Z][A-Z0-9-]*"$/.test(result.error ?? "");
}

// A wrong password or a refusal of the sending account pauses the campaign.
// A permanent refusal tied to one recipient does not.
function pausesTheCampaign(result: {
  responseCode?: number; command?: string; response?: string; error?: string;
}, recipient?: string): boolean {
  const code = result.responseCode;
  const command = result.command ?? "";
  const permanent = code != null && code >= 500 && code < 600;
  if (missingCredentials(result)) return true;
  if (code != null && AUTH_REPLY_CODES.has(code)) return true;
  if (command.startsWith("AUTH") && permanent) return true;
  const status = enhancedStatus(result.response);
  if (status != null && SENDER_STATUS.has(status)) return true;
  if (command.startsWith("MAIL FROM") && permanent) return true;
  if (permanent && recipientScopedRefusal(result.response)) return false;
  if (permanent && unverifiedSender(result.response, recipient)) return true;
  if (permanent && accountSenderRefusal(result.response)) return true;
  if (permanent && explicitSenderRefusal(result.response)) return true;
  return false;
}

// Retry or stop from the numeric reply code. The error text is not a code:
// "ECONNREFUSED 127.0.0.1:587" contains 587 and is not a 5xx rejection.
function replyStopsRetry(responseCode: number | undefined): boolean {
  return responseCode != null && responseCode >= 500 && responseCode < 600;
}

async function processSend(sendId: string): Promise<"sent" | "retry" | "failed" | "skipped" | "paused"> {
  const send = await prisma.campaignSend.findUnique({
    where: { id: sendId },
    include: { campaign: { include: { template: true } }, contact: true },
  });
  if (!send) return "failed";

  // Claim the row.
  const claimed = await prisma.campaignSend.updateMany({
    where: { id: send.id, status: "queued", campaign: { status: "sending" } },
    data: { status: "sending", attempts: { increment: 1 } },
  });
  if (!claimed.count) return "skipped";

  const { campaign, contact } = send;
  const membership = await prisma.listMember.count({ where: {
    contactId: contact.id, status: "confirmed",
    list: { campaignLists: { some: { campaignId: campaign.id } } },
  } });
  if (["unsubscribed", "bounced"].includes(contact.status) || !membership) {
    await prisma.campaignSend.update({ where: { id: send.id }, data: {
      status: "skipped", skippedReason: "Recipient suppressed before delivery", nextAttemptAt: null,
    } });
    return "skipped";
  }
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

  // A bad login or a rejected sender stops the campaign. The contact keeps
  // every attempt, and the SMTP text is the reason shown on the send.
  if (pausesTheCampaign(result, send.email)) {
    await prisma.$transaction([
      prisma.campaign.update({
        where: { id: campaign.id },
        data: { status: "paused" },
      }),
      prisma.campaignSend.update({
        where: { id: send.id },
        data: {
          status: "queued",
          attempts: send.attempts,
          lastError: result.error,
          nextAttemptAt: new Date(),
        },
      }),
    ]);
    return "paused";
  }

  // Failure: retry with exponential backoff or terminal fail.
  const attempts = send.attempts + 1;
  const terminal = replyStopsRetry(result.responseCode) || attempts >= send.maxAttempts;
  if (terminal) {
    // Only a definitive recipient rejection suppresses the contact.
    await prisma.$transaction([
      prisma.campaignSend.update({
        where: { id: send.id },
        data: { status: "failed", lastError: result.error, nextAttemptAt: null },
      }),
      prisma.campaign.update({
        where: { id: campaign.id },
        data: { failCount: { increment: 1 } },
      }),
      ...(result.hardBounce === true ? [prisma.contact.update({
        where: { id: contact.id }, data: { status: "bounced" },
      })] : []),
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
    else if (outcome === "failed") res.failed++;
    else if (outcome === "paused") break;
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
  const recent: number[] = [];

  console.log(`[queue] worker started — default rate ${ratePerMinute}/min, ${tickMs}ms tick`);

  // eslint-disable-next-line no-constant-condition
  while (running) {
    try {
      await promoteDueScheduledCampaigns();
      const setting = await getActiveSmtpSetting();
      const rate = Math.max(1, setting?.ratePerMinute ?? ratePerMinute);
      const now = Date.now();
      while (recent.length && recent[0] <= now - 60000) recent.shift();
      const remaining = Math.max(0, rate - recent.length);
      const r = remaining ? await drainOnce(Math.min(remaining, Math.max(1, Math.floor(rate / 12))))
        : { picked: 0, sent: 0, retried: 0, failed: 0 };
      for (let i = 0; i < r.picked; i++) recent.push(Date.now());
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
