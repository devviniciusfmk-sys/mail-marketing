// /api/campaigns/[id] — GET · PATCH (edit + set target lists) · DELETE. Admin-only.
// Scheduling and lifecycle actions live under ./schedule, ./send, ./pause, ./resume.
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { CAMPAIGN_CONTENT_TYPE } from "@/lib/enums";
import type { CampaignStatus } from "@/lib/enums";
import { isEditable } from "@/lib/campaigns";
import { handler, ok, fail, requireAdminApi, parseBody } from "@/lib/api";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handler(async (_req: Request, { params: pendingParams }: Ctx): Promise<NextResponse> => {
  const params = await pendingParams;
  await requireAdminApi();
  const campaign = await prisma.campaign.findUnique({
    where: { id: params.id },
    include: {
      template: { select: { id: true, name: true } },
      campaignLists: { include: { list: { select: { id: true, name: true } } } },
    },
  });
  if (!campaign) return fail("Campaign not found.", 404);
  return ok(campaign);
});

const updateSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  subject: z.string().min(1).max(500).optional(),
  fromName: z.string().max(200).nullish(),
  fromEmail: z.string().email().nullish(),
  templateId: z.string().uuid().nullish(),
  bodyHtml: z.string().optional(),
  bodyText: z.string().nullish(),
  contentType: z.enum(CAMPAIGN_CONTENT_TYPE).optional(),
  trackOpens: z.boolean().optional(),
  trackClicks: z.boolean().optional(),
  listIds: z.array(z.string().uuid()).optional(),
});

export const PATCH = handler(async (req: Request, { params: pendingParams }: Ctx): Promise<NextResponse> => {
  const params = await pendingParams;
  await requireAdminApi();
  const body = await parseBody(req, updateSchema);

  const existing = await prisma.campaign.findUnique({ where: { id: params.id }, select: { status: true } });
  if (!existing) return fail("Campaign not found.", 404);
  if (!isEditable(existing.status as CampaignStatus)) {
    return fail(`Cannot edit a campaign in status "${existing.status}".`, 409);
  }

  const campaign = await prisma.$transaction(async (tx) => {
    if (body.listIds) {
      await tx.campaignList.deleteMany({ where: { campaignId: params.id } });
      if (body.listIds.length) {
        await tx.campaignList.createMany({
          data: body.listIds.map((listId) => ({ campaignId: params.id, listId })),
          skipDuplicates: true,
        });
      }
    }
    return tx.campaign.update({
      where: { id: params.id },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.subject !== undefined ? { subject: body.subject } : {}),
        ...(body.fromName !== undefined ? { fromName: body.fromName } : {}),
        ...(body.fromEmail !== undefined ? { fromEmail: body.fromEmail } : {}),
        ...(body.templateId !== undefined ? { templateId: body.templateId } : {}),
        ...(body.bodyHtml !== undefined ? { bodyHtml: body.bodyHtml } : {}),
        ...(body.bodyText !== undefined ? { bodyText: body.bodyText } : {}),
        ...(body.contentType ? { contentType: body.contentType } : {}),
        ...(body.trackOpens !== undefined ? { trackOpens: body.trackOpens } : {}),
        ...(body.trackClicks !== undefined ? { trackClicks: body.trackClicks } : {}),
      },
      include: { campaignLists: true },
    });
  });
  return ok(campaign);
});

export const DELETE = handler(async (_req: Request, { params: pendingParams }: Ctx): Promise<NextResponse> => {
  const params = await pendingParams;
  await requireAdminApi();
  await prisma.campaign.delete({ where: { id: params.id } });
  return ok({ deleted: true });
});
