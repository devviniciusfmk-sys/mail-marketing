// /api/lists/[id] — GET · PATCH · DELETE. Admin-only.
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { LIST_TYPE, LIST_OPT_IN } from "@/lib/enums";
import { handler, ok, fail, requireAdminApi, parseBody } from "@/lib/api";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handler(async (_req: Request, { params: pendingParams }: Ctx): Promise<NextResponse> => {
  const params = await pendingParams;
  await requireAdminApi();
  const list = await prisma.list.findUnique({
    where: { id: params.id },
    include: { _count: { select: { members: true } } },
  });
  if (!list) return fail("List not found.", 404);
  return ok(list);
});

const updateSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  description: z.string().max(2000).nullish(),
  type: z.enum(LIST_TYPE).optional(),
  optIn: z.enum(LIST_OPT_IN).optional(),
  tags: z.array(z.string()).optional(),
});

export const PATCH = handler(async (req: Request, { params: pendingParams }: Ctx): Promise<NextResponse> => {
  const params = await pendingParams;
  await requireAdminApi();
  const body = await parseBody(req, updateSchema);
  const list = await prisma.list.update({
    where: { id: params.id },
    data: {
      ...(body.name !== undefined ? { name: body.name } : {}),
      ...(body.description !== undefined ? { description: body.description } : {}),
      ...(body.type ? { type: body.type } : {}),
      ...(body.optIn ? { optIn: body.optIn } : {}),
      ...(body.tags ? { tags: body.tags } : {}),
    },
  });
  return ok(list);
});

export const DELETE = handler(async (_req: Request, { params: pendingParams }: Ctx): Promise<NextResponse> => {
  const params = await pendingParams;
  await requireAdminApi();
  await prisma.list.delete({ where: { id: params.id } });
  return ok({ deleted: true });
});
