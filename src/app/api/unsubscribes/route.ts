// GET /api/unsubscribes — suppression ledger, filterable by campaign/contact. Admin-only.
// Writes happen through the public unsubscribe flow (/api/unsubscribe/[token]).
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handler, ok, requireAdminApi } from "@/lib/api";
import type { Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";

export const GET = handler(async (req: Request): Promise<NextResponse> => {
  await requireAdminApi();
  const url = new URL(req.url);
  const campaignId = url.searchParams.get("campaignId")?.trim();
  const contactId = url.searchParams.get("contactId")?.trim();
  const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
  const pageSize = Math.min(200, Math.max(1, Number(url.searchParams.get("pageSize")) || 50));

  const where: Prisma.UnsubscribeWhereInput = {};
  if (campaignId) where.campaignId = campaignId;
  if (contactId) where.contactId = contactId;

  const [items, total] = await Promise.all([
    prisma.unsubscribe.findMany({
      where,
      include: { contact: { select: { id: true, email: true } } },
      orderBy: { unsubscribedAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.unsubscribe.count({ where }),
  ]);
  return ok({ items, total, page, pageSize });
});
