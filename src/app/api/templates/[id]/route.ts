// /api/templates/[id] — GET · PATCH · DELETE. Admin-only.
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { TEMPLATE_TYPE } from "@/lib/enums";
import { handler, ok, fail, requireAdminApi, parseBody } from "@/lib/api";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handler(async (_req: Request, { params: pendingParams }: Ctx): Promise<NextResponse> => {
  const params = await pendingParams;
  await requireAdminApi();
  const template = await prisma.template.findUnique({ where: { id: params.id } });
  if (!template) return fail("Template not found.", 404);
  return ok(template);
});

const updateSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  type: z.enum(TEMPLATE_TYPE).optional(),
  subject: z.string().max(500).nullish(),
  bodyHtml: z.string().min(1).optional(),
  bodyText: z.string().nullish(),
  isDefault: z.boolean().optional(),
});

export const PATCH = handler(async (req: Request, { params: pendingParams }: Ctx): Promise<NextResponse> => {
  const params = await pendingParams;
  await requireAdminApi();
  const body = await parseBody(req, updateSchema);

  const template = await prisma.$transaction(async (tx) => {
    if (body.isDefault) {
      await tx.template.updateMany({ where: { isDefault: true, NOT: { id: params.id } }, data: { isDefault: false } });
    }
    return tx.template.update({
      where: { id: params.id },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.type ? { type: body.type } : {}),
        ...(body.subject !== undefined ? { subject: body.subject } : {}),
        ...(body.bodyHtml !== undefined ? { bodyHtml: body.bodyHtml } : {}),
        ...(body.bodyText !== undefined ? { bodyText: body.bodyText } : {}),
        ...(body.isDefault !== undefined ? { isDefault: body.isDefault } : {}),
      },
    });
  });
  return ok(template);
});

export const DELETE = handler(async (_req: Request, { params: pendingParams }: Ctx): Promise<NextResponse> => {
  const params = await pendingParams;
  await requireAdminApi();
  await prisma.template.delete({ where: { id: params.id } });
  return ok({ deleted: true });
});
