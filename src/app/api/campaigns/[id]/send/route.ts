// POST /api/campaigns/[id]/send — materialize campaign_sends + start sending
// (contract §5 reserved; flow 5). Admin-only. The queue worker drains the ledger.
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { materializeCampaignSends } from "@/lib/queue";
import type { CampaignStatus } from "@/lib/enums";
import { handler, ok, fail, requireAdminApi } from "@/lib/api";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export const POST = handler(async (_req: Request, { params: pendingParams }: Ctx): Promise<NextResponse> => {
  const params = await pendingParams;
  await requireAdminApi();
  const campaign = await prisma.campaign.findUnique({
    where: { id: params.id },
    select: { status: true, _count: { select: { campaignLists: true } } },
  });
  if (!campaign) return fail("Campaign not found.", 404);

  const status = campaign.status as CampaignStatus;
  if (status !== "draft" && status !== "scheduled") {
    return fail(`Cannot send a campaign in status "${status}".`, 409);
  }
  if (campaign._count.campaignLists === 0) return fail("Campaign has no target lists.", 422);

  const result = await materializeCampaignSends(params.id);
  return ok({ ...result, message: "Recipients materialized; the worker is now sending." });
});
