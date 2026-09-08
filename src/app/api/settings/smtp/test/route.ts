// POST /api/settings/smtp/test — verify SMTP + send a test email (flow 13).
// Body: { to } (defaults to the logged-in admin). Admin-only.
import { NextResponse } from "next/server";
import { z } from "zod";
import { sendTestEmail } from "@/lib/mailer";
import { handler, ok, fail, requireAdminApi, parseBody } from "@/lib/api";

export const dynamic = "force-dynamic";

const schema = z.object({ to: z.string().email().optional() });

export const POST = handler(async (req: Request): Promise<NextResponse> => {
  const admin = await requireAdminApi();
  const body = await parseBody(req, schema);
  const to = body.to ?? admin.email;

  const result = await sendTestEmail(to);
  if (!result.ok) return fail(result.error, 502);
  return ok({ sent: true, to, messageId: result.messageId });
});
