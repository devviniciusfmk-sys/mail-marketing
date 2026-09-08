// SCREEN 2 — Dashboard data layer (server-only, read-only).
// Reads live metrics directly via the Prisma client (allowed read-only path per the
// screen brief). No src/lib server modules (auth/mailer/queue) are imported here — a
// dashboard only reads. All aggregation is done in a single Promise.all round.
import { prisma } from "@/lib/db";
import type { CampaignSendStatus, ContactStatus } from "@/lib/enums";

export interface RecentCampaign {
  id: string;
  name: string;
  subject: string;
  status: string;
  sentCount: number;
  failCount: number;
  createdAt: Date;
}

export interface TopList {
  id: string;
  name: string;
  type: string;
  memberCount: number;
}

export interface DashboardData {
  totals: {
    contacts: number;
    newContacts30d: number;
    lists: number;
    campaigns: number;
    activeCampaigns: number; // sending or scheduled
  };
  contactsByStatus: Array<{ status: ContactStatus; count: number }>;
  sends: {
    total: number;
    delivered: number; // status = sent
    byStatus: Array<{ status: CampaignSendStatus; count: number }>;
  };
  engagement: {
    totalOpens: number;
    totalClicks: number;
    uniqueOpens: number; // distinct sends with >=1 open
    uniqueClicks: number; // distinct sends with >=1 click
  };
  recentCampaigns: RecentCampaign[];
  topLists: TopList[];
}

const CONTACT_STATUS_ORDER: ContactStatus[] = [
  "enabled",
  "unconfirmed",
  "unsubscribed",
  "bounced",
];
const SEND_STATUS_ORDER: CampaignSendStatus[] = [
  "queued",
  "sending",
  "sent",
  "failed",
  "skipped",
];

export async function getDashboardData(): Promise<DashboardData> {
  const since30 = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const [
    contacts,
    newContacts30d,
    lists,
    campaigns,
    activeCampaigns,
    contactStatusGroups,
    sendStatusGroups,
    totalOpens,
    totalClicks,
    uniqueOpenGroups,
    uniqueClickGroups,
    recentCampaignsRaw,
    topListsRaw,
  ] = await Promise.all([
    prisma.contact.count(),
    prisma.contact.count({ where: { createdAt: { gte: since30 } } }),
    prisma.list.count(),
    prisma.campaign.count(),
    prisma.campaign.count({ where: { status: { in: ["sending", "scheduled"] } } }),
    prisma.contact.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.campaignSend.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.event.count({ where: { type: "open" } }),
    prisma.event.count({ where: { type: "click" } }),
    prisma.event.groupBy({ by: ["campaignSendId"], where: { type: "open" } }),
    prisma.event.groupBy({ by: ["campaignSendId"], where: { type: "click" } }),
    prisma.campaign.findMany({
      orderBy: { createdAt: "desc" },
      take: 6,
      select: {
        id: true,
        name: true,
        subject: true,
        status: true,
        sentCount: true,
        failCount: true,
        createdAt: true,
      },
    }),
    prisma.list.findMany({
      take: 5,
      orderBy: { members: { _count: "desc" } },
      select: {
        id: true,
        name: true,
        type: true,
        _count: { select: { members: true } },
      },
    }),
  ]);

  const contactCountByStatus = new Map<string, number>();
  for (const g of contactStatusGroups) contactCountByStatus.set(g.status, g._count._all);

  const sendCountByStatus = new Map<string, number>();
  for (const g of sendStatusGroups) sendCountByStatus.set(g.status, g._count._all);

  const totalSends = sendStatusGroups.reduce((sum, g) => sum + g._count._all, 0);

  return {
    totals: {
      contacts,
      newContacts30d,
      lists,
      campaigns,
      activeCampaigns,
    },
    contactsByStatus: CONTACT_STATUS_ORDER.map((status) => ({
      status,
      count: contactCountByStatus.get(status) ?? 0,
    })),
    sends: {
      total: totalSends,
      delivered: sendCountByStatus.get("sent") ?? 0,
      byStatus: SEND_STATUS_ORDER.map((status) => ({
        status,
        count: sendCountByStatus.get(status) ?? 0,
      })),
    },
    engagement: {
      totalOpens,
      totalClicks,
      uniqueOpens: uniqueOpenGroups.length,
      uniqueClicks: uniqueClickGroups.length,
    },
    recentCampaigns: recentCampaignsRaw,
    topLists: topListsRaw.map((l) => ({
      id: l.id,
      name: l.name,
      type: l.type,
      memberCount: l._count.members,
    })),
  };
}
