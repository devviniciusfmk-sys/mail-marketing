// /api/lists/[id]/members/[memberId] — PATCH (status) · DELETE (remove). Admin-only.
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { LIST_MEMBER_STATUS } from "@/lib/enums";
import { handler, ok, requireAdminApi, parseBody } from "@/lib/api";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string; memberId: string }> };

const patchSchema = z.object({ status: z.enum(LIST_MEMBER_STATUS) });

export const PATCH = handler(async (req: Request, { params: pendingParams }: Ctx): Promise<NextResponse> => {
  const params = await pendingParams;
  await requireAdminApi();
  const body = await parseBody(req, patchSchema);
  const member = await prisma.listMember.update({
    where: { id: params.memberId },
    data: {
      status: body.status,
      unsubscribedAt: body.status === "unsubscribed" ? new Date() : null,
    },
  });
  return ok(member);
});

export const DELETE = handler(async (_req: Request, { params: pendingParams }: Ctx): Promise<NextResponse> => {
  const params = await pendingParams;
  await requireAdminApi();
  await prisma.listMember.delete({ where: { id: params.memberId } });
  return ok({ deleted: true });
});
