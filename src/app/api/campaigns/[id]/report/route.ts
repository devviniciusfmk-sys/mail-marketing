// GET /api/campaigns/[id]/report — delivery + open/click/unsub aggregates (flow 12).
// Admin-only. Powers the Campaign report screen (13).
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { campaignReport } from "@/lib/campaigns";
import { handler, ok, fail, requireAdminApi } from "@/lib/api";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handler(async (_req: Request, { params: pendingParams }: Ctx): Promise<NextResponse> => {
  const params = await pendingParams;
  await requireAdminApi();
  const campaign = await prisma.campaign.findUnique({
    where: { id: params.id },
    select: { id: true, name: true, subject: true, status: true, sentCount: true, failCount: true, startedAt: true, finishedAt: true },
  });
  if (!campaign) return fail("Campaign not found.", 404);

  const report = await campaignReport(params.id);
  return ok({ campaign, ...report });
});
