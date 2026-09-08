// Unsubscribe processing (contract §A.9 + flow 10). Shared by the public
// unsubscribe page (server action) and POST /api/unsubscribe/[token].
// On unsubscribe: insert an `unsubscribes` row AND flip state:
//   scope=global -> contacts.status='unsubscribed' + all memberships unsubscribed
//   scope=list   -> that list_members row -> 'unsubscribed'
import { prisma } from "@/lib/db";
import type { UnsubscribeScope } from "@/lib/enums";

export async function getContactByUnsubToken(token: string) {
  return prisma.contact.findUnique({
    where: { unsubscribeToken: token },
    select: { id: true, email: true, name: true, status: true },
  });
}

export type ApplyUnsubscribeInput = {
  token: string;
  scope?: UnsubscribeScope;
  listId?: string | null;
  campaignId?: string | null;
  reason?: string | null;
};

export type ApplyUnsubscribeResult =
  | { ok: true; alreadyUnsubscribed: boolean; email: string }
  | { ok: false; error: string };

export async function applyUnsubscribe(
  input: ApplyUnsubscribeInput,
): Promise<ApplyUnsubscribeResult> {
  const contact = await prisma.contact.findUnique({
    where: { unsubscribeToken: input.token },
    select: { id: true, email: true, status: true },
  });
  if (!contact) return { ok: false, error: "This unsubscribe link is invalid or expired." };

  const scope: UnsubscribeScope = input.scope ?? "global";
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    await tx.unsubscribe.create({
      data: {
        contactId: contact.id,
        campaignId: input.campaignId ?? null,
        listId: scope === "list" ? input.listId ?? null : null,
        scope,
        reason: input.reason ?? null,
        unsubscribedAt: now,
      },
    });

    if (scope === "list" && input.listId) {
      await tx.listMember.updateMany({
        where: { contactId: contact.id, listId: input.listId },
        data: { status: "unsubscribed", unsubscribedAt: now },
      });
    } else {
      // Global: suppress the contact and every membership.
      await tx.contact.update({
        where: { id: contact.id },
        data: { status: "unsubscribed" },
      });
      await tx.listMember.updateMany({
        where: { contactId: contact.id, status: { not: "unsubscribed" } },
        data: { status: "unsubscribed", unsubscribedAt: now },
      });
    }
  });

  return {
    ok: true,
    alreadyUnsubscribed: contact.status === "unsubscribed",
    email: contact.email,
  };
}
