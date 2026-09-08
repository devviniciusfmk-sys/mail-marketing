// /api/templates — GET (list) · POST (create). Admin-only.
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { TEMPLATE_TYPE } from "@/lib/enums";
import { handler, ok, requireAdminApi, parseBody } from "@/lib/api";

export const dynamic = "force-dynamic";

export const GET = handler(async (): Promise<NextResponse> => {
  await requireAdminApi();
  const items = await prisma.template.findMany({ orderBy: { createdAt: "desc" } });
  return ok({ items });
});

const createSchema = z.object({
  name: z.string().min(1).max(200),
  type: z.enum(TEMPLATE_TYPE).optional(),
  subject: z.string().max(500).nullish(),
  bodyHtml: z.string().min(1),
  bodyText: z.string().nullish(),
  isDefault: z.boolean().optional(),
});

export const POST = handler(async (req: Request): Promise<NextResponse> => {
  await requireAdminApi();
  const body = await parseBody(req, createSchema);

  const template = await prisma.$transaction(async (tx) => {
    if (body.isDefault) await tx.template.updateMany({ where: { isDefault: true }, data: { isDefault: false } });
    return tx.template.create({
      data: {
        name: body.name,
        type: body.type ?? "campaign",
        subject: body.subject ?? null,
        bodyHtml: body.bodyHtml,
        bodyText: body.bodyText ?? null,
        isDefault: body.isDefault ?? false,
      },
    });
  });
  return ok(template, { status: 201 });
});
