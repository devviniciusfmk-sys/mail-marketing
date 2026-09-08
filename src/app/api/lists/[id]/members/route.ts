// /api/lists/[id]/members — GET (members of a list) · POST (add a member). Admin-only.
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { LIST_MEMBER_STATUS } from "@/lib/enums";
import { handler, ok, requireAdminApi, parseBody } from "@/lib/api";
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

  const where: Prisma.ListMemberWhereInput = { listId: params.id };
  if (status && LIST_MEMBER_STATUS.includes(status as never)) where.status = status;

  const [items, total] = await Promise.all([
    prisma.listMember.findMany({
      where,
      include: { contact: { select: { id: true, email: true, name: true, status: true } } },
      orderBy: { subscribedAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.listMember.count({ where }),
  ]);
  return ok({ items, total, page, pageSize });
});

const addSchema = z.object({
  contactId: z.string().uuid(),
  status: z.enum(LIST_MEMBER_STATUS).optional(),
});

export const POST = handler(async (req: Request, { params: pendingParams }: Ctx): Promise<NextResponse> => {
  const params = await pendingParams;
  await requireAdminApi();
  const body = await parseBody(req, addSchema);
  const member = await prisma.listMember.upsert({
    where: { contactId_listId: { contactId: body.contactId, listId: params.id } },
    update: { status: body.status ?? "confirmed", unsubscribedAt: null },
    create: { contactId: body.contactId, listId: params.id, status: body.status ?? "confirmed" },
  });
  return ok(member, { status: 201 });
});
