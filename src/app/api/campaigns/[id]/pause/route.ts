// POST /api/campaigns/[id]/pause — sending -> paused (flow 7). Worker stops
// picking this campaign's queued rows. Admin-only.
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import type { CampaignStatus } from "@/lib/enums";
import { canTransition } from "@/lib/campaigns";
import { handler, ok, fail, requireAdminApi } from "@/lib/api";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export const POST = handler(async (_req: Request, { params: pendingParams }: Ctx): Promise<NextResponse> => {
  const params = await pendingParams;
  await requireAdminApi();
  const campaign = await prisma.campaign.findUnique({ where: { id: params.id }, select: { status: true } });
  if (!campaign) return fail("Campaign not found.", 404);
  if (!canTransition(campaign.status as CampaignStatus, "paused")) {
    return fail(`Cannot pause a campaign in status "${campaign.status}".`, 409);
  }
  const updated = await prisma.campaign.update({ where: { id: params.id }, data: { status: "paused" } });
  return ok(updated);
});
