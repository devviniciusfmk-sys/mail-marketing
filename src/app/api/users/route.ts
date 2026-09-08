// /api/users — GET (list admins) · POST (create admin). Admin-only.
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { handler, ok, requireAdminApi, parseBody } from "@/lib/api";

export const dynamic = "force-dynamic";

export const GET = handler(async (): Promise<NextResponse> => {
  await requireAdminApi();
  const items = await prisma.user.findMany({
    orderBy: { createdAt: "asc" },
    select: { id: true, email: true, name: true, role: true, isActive: true, lastLoginAt: true, createdAt: true },
  });
  return ok({ items });
});

const createSchema = z.object({
  email: z.string().email(),
  name: z.string().max(200).nullish(),
  password: z.string().min(8),
  isActive: z.boolean().optional(),
});

export const POST = handler(async (req: Request): Promise<NextResponse> => {
  await requireAdminApi();
  const body = await parseBody(req, createSchema);
  const user = await prisma.user.create({
    data: {
      email: body.email.trim().toLowerCase(),
      name: body.name ?? null,
      passwordHash: await hashPassword(body.password),
      role: "admin",
      isActive: body.isActive ?? true,
    },
    select: { id: true, email: true, name: true, role: true, isActive: true, createdAt: true },
  });
  return ok(user, { status: 201 });
});
