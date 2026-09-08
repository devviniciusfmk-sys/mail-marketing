// Server-only data query for the Campaigns list screen (SCREEN 10).
// All prisma calls for the list fetch live here; page.tsx imports and calls this.
// Do NOT import this from client components — it uses prisma (server-only).
import { prisma } from "@/lib/db";
import type { CampaignStatus } from "@/lib/enums";
import type { CampaignRow } from "./_components/types";

/**
 * Fetch all campaigns ordered newest-first, with denormalized counts needed for
 * the list table (list targets, recipient queue size, sent/failed counters).
 */
export async function listCampaigns(): Promise<CampaignRow[]> {
  const rows = await prisma.campaign.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      template: { select: { name: true } },
      _count: { select: { sends: true, campaignLists: true } },
    },
  });

  return rows.map((c) => ({
    id: c.id,
    name: c.name,
    subject: c.subject,
    status: c.status as CampaignStatus,
    templateName: c.template?.name ?? null,
    listCount: c._count.campaignLists,
    sendCount: c._count.sends,
    sentCount: c.sentCount,
    failCount: c.failCount,
    scheduledAt: c.scheduledAt ? c.scheduledAt.toISOString() : null,
    createdAt: c.createdAt.toISOString(),
  }));
}
