// /api/contacts/[id] — GET · PATCH · DELETE. Admin-only.
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { CONTACT_STATUS } from "@/lib/enums";
import { handler, ok, fail, requireAdminApi, parseBody } from "@/lib/api";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handler(async (_req: Request, { params: pendingParams }: Ctx): Promise<NextResponse> => {
  const params = await pendingParams;
  await requireAdminApi();
  const contact = await prisma.contact.findUnique({
    where: { id: params.id },
    include: {
      memberships: { include: { list: { select: { id: true, name: true } } } },
      events: { orderBy: { occurredAt: "desc" }, take: 50 },
    },
  });
  if (!contact) return fail("Contact not found.", 404);
  return ok(contact);
});

const updateSchema = z.object({
  email: z.string().email().optional(),
  name: z.string().max(200).nullish(),
  status: z.enum(CONTACT_STATUS).optional(),
  attributes: z.record(z.any()).optional(),
});

export const PATCH = handler(async (req: Request, { params: pendingParams }: Ctx): Promise<NextResponse> => {
  const params = await pendingParams;
  await requireAdminApi();
  const body = await parseBody(req, updateSchema);
  const contact = await prisma.contact.update({
    where: { id: params.id },
    data: {
      ...(body.email ? { email: body.email.trim().toLowerCase() } : {}),
      ...(body.name !== undefined ? { name: body.name } : {}),
      ...(body.status ? { status: body.status } : {}),
      ...(body.attributes ? { attributes: body.attributes } : {}),
    },
  });
  return ok(contact);
});

export const DELETE = handler(async (_req: Request, { params: pendingParams }: Ctx): Promise<NextResponse> => {
  const params = await pendingParams;
  await requireAdminApi();
  await prisma.contact.delete({ where: { id: params.id } });
  return ok({ deleted: true });
});
