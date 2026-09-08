// POST /api/campaigns/[id]/test — send a single test email (flow, screen 12).
// Body: { to } (defaults to the logged-in admin). Renders the campaign exactly as a
// real send (merge fields, tracking) but does NOT touch campaign_sends. Admin-only.
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { sendMail } from "@/lib/mailer";
import { renderEmail, unsubscribeUrl } from "@/lib/render";
import { generateToken } from "@/lib/tokens";
import type { CampaignContentType } from "@/lib/enums";
import { handler, ok, fail, requireAdminApi, parseBody } from "@/lib/api";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const schema = z.object({ to: z.string().email().optional() });

export const POST = handler(async (req: Request, { params: pendingParams }: Ctx): Promise<NextResponse> => {
  const params = await pendingParams;
  const admin = await requireAdminApi();
  const body = await parseBody(req, schema);
  const to = body.to ?? admin.email;

  const campaign = await prisma.campaign.findUnique({
    where: { id: params.id },
    include: { template: true },
  });
  if (!campaign) return fail("Campaign not found.", 404);

  const rendered = renderEmail(
    {
      subject: campaign.subject,
      bodyHtml: campaign.bodyHtml,
      bodyText: campaign.bodyText,
      templateHtml: campaign.template?.bodyHtml ?? null,
      contentType: campaign.contentType as CampaignContentType,
    },
    {
      name: admin.name ?? "Test Recipient",
      email: to,
      unsubscribeUrl: unsubscribeUrl("test-" + generateToken(8)),
      sendToken: "test-" + generateToken(8),
      trackOpens: campaign.trackOpens,
      trackClicks: campaign.trackClicks,
    },
  );

  const result = await sendMail({
    to,
    subject: `[TEST] ${rendered.subject}`,
    html: rendered.html,
    text: rendered.text,
    fromName: campaign.fromName,
    fromEmail: campaign.fromEmail,
  });

  if (!result.ok) return fail(`Test send failed: ${result.error}`, 502);
  return ok({ sent: true, to, messageId: result.messageId });
});
