// /api/contacts — GET (list, filterable) · POST (create). Admin-only.
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { generateToken } from "@/lib/tokens";
import { CONTACT_STATUS } from "@/lib/enums";
import { handler, ok, requireAdminApi, parseBody } from "@/lib/api";
import type { Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";

export const GET = handler(async (req: Request): Promise<NextResponse> => {
  await requireAdminApi();
  const url = new URL(req.url);
  const search = url.searchParams.get("search")?.trim();
  const status = url.searchParams.get("status")?.trim();
  const listId = url.searchParams.get("listId")?.trim();
  const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
  const pageSize = Math.min(200, Math.max(1, Number(url.searchParams.get("pageSize")) || 50));

  const where: Prisma.ContactWhereInput = {};
  if (search) {
    where.OR = [
      { email: { contains: search, mode: "insensitive" } },
      { name: { contains: search, mode: "insensitive" } },
    ];
  }
  if (status && CONTACT_STATUS.includes(status as never)) where.status = status;
  if (listId) where.memberships = { some: { listId } };

  const [items, total] = await Promise.all([
    prisma.contact.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.contact.count({ where }),
  ]);

  return ok({ items, total, page, pageSize });
});

const createSchema = z.object({
  email: z.string().email(),
  name: z.string().max(200).nullish(),
  status: z.enum(CONTACT_STATUS).optional(),
  attributes: z.record(z.any()).optional(),
  listIds: z.array(z.string().uuid()).optional(),
});

export const POST = handler(async (req: Request): Promise<NextResponse> => {
  await requireAdminApi();
  const body = await parseBody(req, createSchema);
  const email = body.email.trim().toLowerCase();

  const contact = await prisma.contact.create({
    data: {
      email,
      name: body.name ?? null,
      status: body.status ?? "enabled",
      attributes: body.attributes ?? {},
      unsubscribeToken: generateToken(),
      trackingToken: generateToken(),
      memberships: body.listIds?.length
        ? { create: body.listIds.map((listId) => ({ listId, status: "confirmed" as const })) }
        : undefined,
    },
  });

  return ok(contact, { status: 201 });
});
