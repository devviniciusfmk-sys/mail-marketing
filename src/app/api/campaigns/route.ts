// /api/campaigns — GET (list + headline stats) · POST (create + target lists). Admin-only.
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { CAMPAIGN_CONTENT_TYPE } from "@/lib/enums";
import { handler, ok, requireAdminApi, parseBody } from "@/lib/api";

export const dynamic = "force-dynamic";

export const GET = handler(async (): Promise<NextResponse> => {
  await requireAdminApi();
  const items = await prisma.campaign.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      template: { select: { id: true, name: true } },
      _count: { select: { sends: true, campaignLists: true } },
    },
  });
  return ok({ items });
});

const createSchema = z.object({
  name: z.string().min(1).max(200),
  subject: z.string().min(1).max(500),
  fromName: z.string().max(200).nullish(),
  fromEmail: z.string().email().nullish(),
  templateId: z.string().uuid().nullish(),
  bodyHtml: z.string().default(""),
  bodyText: z.string().nullish(),
  contentType: z.enum(CAMPAIGN_CONTENT_TYPE).optional(),
  trackOpens: z.boolean().optional(),
  trackClicks: z.boolean().optional(),
  listIds: z.array(z.string().uuid()).optional(),
});

export const POST = handler(async (req: Request): Promise<NextResponse> => {
  await requireAdminApi();
  const body = await parseBody(req, createSchema);

  const campaign = await prisma.campaign.create({
    data: {
      name: body.name,
      subject: body.subject,
      fromName: body.fromName ?? null,
      fromEmail: body.fromEmail ?? null,
      templateId: body.templateId ?? null,
      bodyHtml: body.bodyHtml ?? "",
      bodyText: body.bodyText ?? null,
      contentType: body.contentType ?? "html",
      status: "draft",
      trackOpens: body.trackOpens ?? true,
      trackClicks: body.trackClicks ?? true,
      campaignLists: body.listIds?.length
        ? { create: body.listIds.map((listId) => ({ listId })) }
        : undefined,
    },
    include: { campaignLists: true },
  });
  return ok(campaign, { status: 201 });
});
