// /api/users/[id] — GET · PATCH (name/isActive/password) · DELETE. Admin-only.
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { handler, ok, fail, requireAdminApi, parseBody } from "@/lib/api";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handler(async (_req: Request, { params: pendingParams }: Ctx): Promise<NextResponse> => {
  const params = await pendingParams;
  await requireAdminApi();
  const user = await prisma.user.findUnique({
    where: { id: params.id },
    select: { id: true, email: true, name: true, role: true, isActive: true, lastLoginAt: true, createdAt: true },
  });
  if (!user) return fail("User not found.", 404);
  return ok(user);
});

const updateSchema = z.object({
  name: z.string().max(200).nullish(),
  email: z.string().email().optional(),
  password: z.string().min(8).optional(),
  isActive: z.boolean().optional(),
});

export const PATCH = handler(async (req: Request, { params: pendingParams }: Ctx): Promise<NextResponse> => {
  const params = await pendingParams;
  await requireAdminApi();
  const body = await parseBody(req, updateSchema);
  const user = await prisma.user.update({
    where: { id: params.id },
    data: {
      ...(body.name !== undefined ? { name: body.name } : {}),
      ...(body.email ? { email: body.email.trim().toLowerCase() } : {}),
      ...(body.password ? { passwordHash: await hashPassword(body.password) } : {}),
      ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
    },
    select: { id: true, email: true, name: true, role: true, isActive: true, createdAt: true },
  });
  return ok(user);
});

export const DELETE = handler(async (_req: Request, { params: pendingParams }: Ctx): Promise<NextResponse> => {
  const params = await pendingParams;
  await requireAdminApi();
  // Never leave the instance with zero admins.
  const count = await prisma.user.count();
  if (count <= 1) return fail("Cannot delete the last remaining admin user.", 409);
  await prisma.user.delete({ where: { id: params.id } });
  return ok({ deleted: true });
});
