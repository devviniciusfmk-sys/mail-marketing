// SCREEN 12 — Campaign schedule / send (schedule datetime, send-now, test,
// pause/resume; materializes campaign_sends via the reserved API route). CRUD.
// Server component: loads the campaign + target-list count and the admin's email
// (for the test-send default), then renders the client <SendPanel>.
import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { PageHeader, Button } from "@/components/ui";
import type { CampaignStatus } from "@/lib/enums";
import { SendPanel } from "../../_components/SendPanel";
import { isEditable } from "../../_components/status";
import type { CampaignSendView } from "../../_components/types";

export const dynamic = "force-dynamic";

export default async function CampaignSendPage({ params: pendingParams }: { params: Promise<{ id: string }> }) {
  const params = await pendingParams;
  const [admin, campaign] = await Promise.all([
    requireAdmin(),
    prisma.campaign.findUnique({
      where: { id: params.id },
      select: {
        id: true,
        name: true,
        status: true,
        scheduledAt: true,
        startedAt: true,
        finishedAt: true,
        sentCount: true,
        failCount: true,
        _count: { select: { campaignLists: true } },
      },
    }),
  ]);

  if (!campaign) notFound();

  const status = campaign.status as CampaignStatus;
  const view: CampaignSendView = {
    status,
    scheduledAt: campaign.scheduledAt ? campaign.scheduledAt.toISOString() : null,
    startedAt: campaign.startedAt ? campaign.startedAt.toISOString() : null,
    finishedAt: campaign.finishedAt ? campaign.finishedAt.toISOString() : null,
    sentCount: campaign.sentCount,
    failCount: campaign.failCount,
    listCount: campaign._count.campaignLists,
  };

  return (
    <>
      <PageHeader
        title={`Send: ${campaign.name}`}
        subtitle="Schedule a send time or deliver now — and pause or resume while sending."
        actions={
          isEditable(status) ? (
            <Link href={`/campaigns/${campaign.id}/edit`}>
              <Button variant="secondary">Edit content</Button>
            </Link>
          ) : undefined
        }
      />
      <SendPanel
        campaignId={campaign.id}
        campaignName={campaign.name}
        adminEmail={admin.email}
        view={view}
      />
    </>
  );
}
