// GET /api/dashboard/stats — headline counters for the Dashboard (screen 2). Admin-only.
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handler, ok, requireAdminApi } from "@/lib/api";

export const dynamic = "force-dynamic";

export const GET = handler(async (): Promise<NextResponse> => {
  await requireAdminApi();

  const [contacts, activeContacts, lists, campaigns, sent, opens, clicks, unsubscribed] =
    await Promise.all([
      prisma.contact.count(),
      prisma.contact.count({ where: { status: "enabled" } }),
      prisma.list.count(),
      prisma.campaign.count(),
      prisma.campaignSend.count({ where: { status: "sent" } }),
      prisma.event.count({ where: { type: "open" } }),
      prisma.event.count({ where: { type: "click" } }),
      prisma.contact.count({ where: { status: "unsubscribed" } }),
    ]);

  const recentCampaigns = await prisma.campaign.findMany({
    orderBy: { createdAt: "desc" },
    take: 5,
    select: { id: true, name: true, status: true, sentCount: true, failCount: true, createdAt: true },
  });

  return ok({
    contacts,
    activeContacts,
    lists,
    campaigns,
    sent,
    opens,
    clicks,
    unsubscribed,
    recentCampaigns,
  });
});
