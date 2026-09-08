// POST /api/campaigns/[id]/schedule — set/clear a scheduled send time (flow 4).
// Body: { scheduledAt: ISO } schedules (draft->scheduled); { scheduledAt: null }
// unschedules (scheduled->draft). Admin-only. The scheduler/worker fires due sends.
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import type { CampaignStatus } from "@/lib/enums";
import { canTransition } from "@/lib/campaigns";
import { handler, ok, fail, requireAdminApi, parseBody } from "@/lib/api";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const schema = z.object({
  scheduledAt: z
    .string()
    .datetime()
    .nullable()
    .refine((v) => v === null || new Date(v).getTime() > Date.now(), {
      message: "scheduledAt must be in the future",
    }),
});

export const POST = handler(async (req: Request, { params: pendingParams }: Ctx): Promise<NextResponse> => {
  const params = await pendingParams;
  await requireAdminApi();
  const body = await parseBody(req, schema);
  const campaign = await prisma.campaign.findUnique({ where: { id: params.id }, select: { status: true } });
  if (!campaign) return fail("Campaign not found.", 404);

  const from = campaign.status as CampaignStatus;
  const to: CampaignStatus = body.scheduledAt ? "scheduled" : "draft";
  if (!canTransition(from, to)) return fail(`Cannot move from "${from}" to "${to}".`, 409);

  const updated = await prisma.campaign.update({
    where: { id: params.id },
    data: { status: to, scheduledAt: body.scheduledAt ? new Date(body.scheduledAt) : null },
  });
  return ok(updated);
});
