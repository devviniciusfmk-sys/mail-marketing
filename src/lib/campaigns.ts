// Campaign status-transition rules (contract §2.1 — LOCKED) + report aggregation.
import { prisma } from "@/lib/db";
import type { CampaignStatus } from "@/lib/enums";

const TRANSITIONS: Record<CampaignStatus, CampaignStatus[]> = {
  draft: ["scheduled", "sending"],
  scheduled: ["sending", "draft"],
  sending: ["sent", "paused", "failed"],
  paused: ["sending"],
  sent: [],
  failed: [],
};

export function canTransition(from: CampaignStatus, to: CampaignStatus): boolean {
  return from === to || TRANSITIONS[from]?.includes(to) === true;
}

/** Content is editable only before the campaign starts sending. */
export function isEditable(status: CampaignStatus): boolean {
  return status === "draft" || status === "scheduled";
}

/** Per-campaign delivery + engagement rollup for the report screen (flow 12). */
export async function campaignReport(campaignId: string) {
  const [sendsByStatus, openCount, clickCount, uniqueOpens, uniqueClicks, unsubCount] =
    await Promise.all([
      prisma.campaignSend.groupBy({ by: ["status"], where: { campaignId }, _count: true }),
      prisma.event.count({ where: { campaignId, type: "open" } }),
      prisma.event.count({ where: { campaignId, type: "click" } }),
      prisma.event
        .findMany({ where: { campaignId, type: "open" }, distinct: ["contactId"], select: { contactId: true } })
        .then((r) => r.length),
      prisma.event
        .findMany({ where: { campaignId, type: "click" }, distinct: ["contactId"], select: { contactId: true } })
        .then((r) => r.length),
      prisma.unsubscribe.count({ where: { campaignId } }),
    ]);

  const byStatus: Record<string, number> = {};
  for (const g of sendsByStatus) byStatus[g.status] = g._count as number;

  return {
    sends: byStatus,
    totals: {
      recipients: Object.values(byStatus).reduce((a, b) => a + b, 0),
      sent: byStatus.sent ?? 0,
      failed: byStatus.failed ?? 0,
      queued: byStatus.queued ?? 0,
      skipped: byStatus.skipped ?? 0,
      opens: openCount,
      clicks: clickCount,
      uniqueOpens,
      uniqueClicks,
      unsubscribes: unsubCount,
    },
  };
}
