// Public unsubscribe SUBMIT (contract §5: Route Handler, no auth).
// POST /api/unsubscribe/:token  body: { scope?, listId?, campaignId?, reason? }
// GET  /api/unsubscribe/:token  -> resolve the contact (for a custom UI).
import { NextResponse } from "next/server";
import { z } from "zod";
import { applyUnsubscribe, getContactByUnsubToken } from "@/lib/unsubscribe";
import { handler, ok, fail, parseBody } from "@/lib/api";

export const dynamic = "force-dynamic";

export const GET = handler(
  async (_req: Request, { params: pendingParams }: { params: Promise<{ token: string }> }): Promise<NextResponse> => {
  const params = await pendingParams;
    const contact = await getContactByUnsubToken(params.token);
    if (!contact) return fail("Invalid unsubscribe token.", 404);
    return ok({ email: contact.email, name: contact.name, status: contact.status });
  },
);

const bodySchema = z
  .object({
    scope: z.enum(["global", "list"]).optional(),
    listId: z.string().uuid().nullish(),
    campaignId: z.string().uuid().nullish(),
    reason: z.string().max(500).nullish(),
  });

export const POST = handler(
  async (req: Request, { params: pendingParams }: { params: Promise<{ token: string }> }): Promise<NextResponse> => {
  const params = await pendingParams;
    const body = await parseBody(req, bodySchema);
    const result = await applyUnsubscribe({ token: params.token, ...body });
    if (!result.ok) return fail(result.error, 404);
    return ok({ email: result.email, alreadyUnsubscribed: result.alreadyUnsubscribed });
  },
);
