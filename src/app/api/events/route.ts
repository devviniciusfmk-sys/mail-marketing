// GET /api/events — open/click events, filterable by campaign/contact/type. Admin-only.
// Append-only ledger; there is no write endpoint here (events are created by the
// public /t/o and /t/c tracking endpoints).
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { EVENT_TYPE } from "@/lib/enums";
import { handler, ok, requireAdminApi } from "@/lib/api";
import type { Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";

export const GET = handler(async (req: Request): Promise<NextResponse> => {
  await requireAdminApi();
  const url = new URL(req.url);
  const campaignId = url.searchParams.get("campaignId")?.trim();
  const contactId = url.searchParams.get("contactId")?.trim();
  const type = url.searchParams.get("type")?.trim();
  const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
  const pageSize = Math.min(200, Math.max(1, Number(url.searchParams.get("pageSize")) || 50));

  const where: Prisma.EventWhereInput = {};
  if (campaignId) where.campaignId = campaignId;
  if (contactId) where.contactId = contactId;
  if (type && EVENT_TYPE.includes(type as never)) where.type = type;

  const [items, total] = await Promise.all([
    prisma.event.findMany({
      where,
      orderBy: { occurredAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.event.count({ where }),
  ]);
  return ok({ items, total, page, pageSize });
});
