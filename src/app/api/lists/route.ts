// /api/lists — GET (list + member counts) · POST (create). Admin-only.
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { LIST_TYPE, LIST_OPT_IN } from "@/lib/enums";
import { handler, ok, requireAdminApi, parseBody } from "@/lib/api";

export const dynamic = "force-dynamic";

export const GET = handler(async (): Promise<NextResponse> => {
  await requireAdminApi();
  const lists = await prisma.list.findMany({
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { members: true } } },
  });
  return ok({ items: lists });
});

const createSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(2000).nullish(),
  type: z.enum(LIST_TYPE).optional(),
  optIn: z.enum(LIST_OPT_IN).optional(),
  tags: z.array(z.string()).optional(),
});

export const POST = handler(async (req: Request): Promise<NextResponse> => {
  await requireAdminApi();
  const body = await parseBody(req, createSchema);
  const list = await prisma.list.create({
    data: {
      name: body.name,
      description: body.description ?? null,
      type: body.type ?? "private",
      optIn: body.optIn ?? "single",
      tags: body.tags ?? [],
    },
  });
  return ok(list, { status: 201 });
});
