// /api/settings/smtp: GET (active config) · PATCH (edit the single row). Admin-only.
// The row is env-seeded on boot (see prisma/seed.ts); this lets an admin edit it without redeploy.
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getActiveSmtpSetting } from "@/lib/mailer";
import { SMTP_SECURITY } from "@/lib/enums";
import { handler, ok, requireAdminApi, parseBody } from "@/lib/api";

export const dynamic = "force-dynamic";

export const GET = handler(async (): Promise<NextResponse> => {
  await requireAdminApi();
  const row = await getActiveSmtpSetting();
  // Never leak the stored password back to the client.
  const safe = row ? { ...row, password: row.password ? "********" : null } : null;
  return ok(safe);
});

const patchSchema = z.object({
  host: z.string().min(1).optional(),
  port: z.number().int().min(1).max(65535).optional(),
  username: z.string().nullish(),
  password: z.string().nullish(),
  security: z.enum(SMTP_SECURITY).optional(),
  fromName: z.string().nullish(),
  fromEmail: z.string().email().optional(),
  maxConnections: z.number().int().min(1).max(50).optional(),
  ratePerMinute: z.number().int().min(1).max(100000).optional(),
  isActive: z.boolean().optional(),
});

export const PATCH = handler(async (req: Request): Promise<NextResponse> => {
  await requireAdminApi();
  const body = await parseBody(req, patchSchema);
  const existing = await getActiveSmtpSetting();

  // Ignore the masked password sentinel so we don't overwrite the real one.
  const passwordProvided = body.password !== undefined && body.password !== "********";

  const data = {
    ...(body.host !== undefined ? { host: body.host } : {}),
    ...(body.port !== undefined ? { port: body.port } : {}),
    ...(body.username !== undefined ? { username: body.username } : {}),
    ...(passwordProvided ? { password: body.password } : {}),
    ...(body.security !== undefined ? { security: body.security } : {}),
    ...(body.fromName !== undefined ? { fromName: body.fromName } : {}),
    ...(body.fromEmail !== undefined ? { fromEmail: body.fromEmail } : {}),
    ...(body.maxConnections !== undefined ? { maxConnections: body.maxConnections } : {}),
    ...(body.ratePerMinute !== undefined ? { ratePerMinute: body.ratePerMinute } : {}),
    ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
  };

  const row = existing
    ? await prisma.smtpSetting.update({ where: { id: existing.id }, data })
    : await prisma.smtpSetting.create({
        data: {
          host: body.host ?? "",
          port: body.port ?? 587,
          username: body.username ?? null,
          password: passwordProvided ? body.password ?? null : null,
          security: body.security ?? "starttls",
          fromName: body.fromName ?? null,
          fromEmail: body.fromEmail ?? "",
          maxConnections: body.maxConnections ?? 2,
          ratePerMinute: body.ratePerMinute ?? 60,
          isActive: body.isActive ?? true,
        },
      });

  return ok({ ...row, password: row.password ? "********" : null });
});
