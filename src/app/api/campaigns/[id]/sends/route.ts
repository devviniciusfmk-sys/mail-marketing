// GET /api/campaigns/[id]/sends — per-recipient send rows (report screen 13).
// Admin-only. Filter by ?status= and paginate.
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { CAMPAIGN_SEND_STATUS } from "@/lib/enums";
import { handler, ok, requireAdminApi } from "@/lib/api";
import type { Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handler(async (req: Request, { params: pendingParams }: Ctx): Promise<NextResponse> => {
  const params = await pendingParams;
  await requireAdminApi();
  const url = new URL(req.url);
  const status = url.searchParams.get("status")?.trim();
  const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
  const pageSize = Math.min(200, Math.max(1, Number(url.searchParams.get("pageSize")) || 50));

  const where: Prisma.CampaignSendWhereInput = { campaignId: params.id };
  if (status && CAMPAIGN_SEND_STATUS.includes(status as never)) where.status = status;

  const [items, total] = await Promise.all([
    prisma.campaignSend.findMany({
      where,
      include: { contact: { select: { id: true, email: true, name: true } } },
      orderBy: { createdAt: "asc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.campaignSend.count({ where }),
  ]);
  return ok({ items, total, page, pageSize });
});
