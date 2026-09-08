"use server";

// SCREEN 11 — Campaign compose editor: create / update / schedule / send-now
// server actions. Owned by the campaign-editor screen worker.
//
// Delivery model (contract §2 flows 4-6, mirrors the shared queue worker):
//   • Save draft  -> upsert, status = draft, scheduled_at cleared. No enqueue.
//   • Schedule    -> upsert, status = scheduled, scheduled_at set. Enqueue is
//                    DEFERRED: the queue worker's promoteDueScheduledCampaigns()
//                    materializes campaign_sends when scheduled_at arrives. We do
//                    NOT pre-create rows here — that is the contract's enqueue
//                    mechanism for scheduled sends and avoids stale rows if the
//                    audience is edited before the fire time.
//   • Send now    -> upsert, then materializeCampaignSends(): creates one
//                    campaign_sends row per unique confirmed member (suppressed
//                    contacts -> skipped), and flips the campaign to `sending`.
//                    This is the shared enqueue primitive (src/lib/queue.ts).
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { isEditable } from "@/lib/campaigns";
import { materializeCampaignSends } from "@/lib/queue";
import { CAMPAIGN_CONTENT_TYPE } from "@/lib/enums";
import type { CampaignStatus } from "@/lib/enums";
import type { CampaignInput } from "@/components/campaign-editor/types";

type Ok<T> = { ok: true; data: T };
type Fail = { ok: false; error: string };
export type Result<T> = Ok<T> | Fail;

function fail(msg: string): Fail {
  return { ok: false, error: msg };
}

const inputSchema = z.object({
  name: z.string().trim().min(1, "Give the campaign an internal name.").max(200),
  subject: z.string().trim().min(1, "A subject line is required.").max(500),
  fromName: z.string().trim().max(200).nullable(),
  fromEmail: z
    .string()
    .trim()
    .email("Enter a valid from-email address.")
    .nullable()
    .or(z.literal("").transform(() => null)),
  templateId: z.string().uuid().nullable(),
  bodyHtml: z.string().min(1, "Add some content to send."),
  bodyText: z.string().nullable(),
  contentType: z.enum(CAMPAIGN_CONTENT_TYPE),
  trackOpens: z.boolean(),
  trackClicks: z.boolean(),
  listIds: z.array(z.string().uuid()),
});

/** Validate the shared payload, normalising empty strings to null. */
function parseInput(input: CampaignInput): Result<CampaignInput> {
  const parsed = inputSchema.safeParse({
    ...input,
    fromName: input.fromName?.trim() ? input.fromName.trim() : null,
    fromEmail: input.fromEmail?.trim() ? input.fromEmail.trim() : null,
    bodyText: input.bodyText?.trim() ? input.bodyText : null,
  });
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  return { ok: true, data: parsed.data as CampaignInput };
}

/**
 * Create a new draft campaign or update an existing editable one, syncing its
 * target lists (campaign_lists). Returns the campaign id. Editing is refused
 * once the campaign has left draft/scheduled (the DB is the source of truth).
 */
async function upsertCampaign(id: string | null, input: CampaignInput): Promise<Result<{ id: string }>> {
  const parsed = parseInput(input);
  if (!parsed.ok) return parsed;
  const data = parsed.data;

  try {
    if (id) {
      const existing = await prisma.campaign.findUnique({
        where: { id },
        select: { status: true },
      });
      if (!existing) return fail("Campaign not found.");
      if (!isEditable(existing.status as CampaignStatus)) {
        return fail("This campaign has started sending and can no longer be edited.");
      }

      await prisma.campaign.update({
        where: { id },
        data: {
          name: data.name,
          subject: data.subject,
          fromName: data.fromName,
          fromEmail: data.fromEmail,
          templateId: data.templateId,
          bodyHtml: data.bodyHtml,
          bodyText: data.bodyText,
          contentType: data.contentType,
          trackOpens: data.trackOpens,
          trackClicks: data.trackClicks,
          campaignLists: {
            deleteMany: {},
            create: data.listIds.map((listId) => ({ listId })),
          },
        },
      });
      return { ok: true, data: { id } };
    }

    const created = await prisma.campaign.create({
      data: {
        name: data.name,
        subject: data.subject,
        fromName: data.fromName,
        fromEmail: data.fromEmail,
        templateId: data.templateId,
        bodyHtml: data.bodyHtml,
        bodyText: data.bodyText,
        contentType: data.contentType,
        trackOpens: data.trackOpens,
        trackClicks: data.trackClicks,
        status: "draft",
        campaignLists: {
          create: data.listIds.map((listId) => ({ listId })),
        },
      },
      select: { id: true },
    });
    return { ok: true, data: { id: created.id } };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to save campaign.";
    if (/Foreign key|P2003/.test(msg)) return fail("One of the selected lists or templates no longer exists.");
    return fail(msg);
  }
}

// ── Save as draft ──────────────────────────────────────────────────────────────
export async function saveCampaignDraft(
  id: string | null,
  input: CampaignInput,
): Promise<Result<{ id: string }>> {
  await requireAdmin();
  const res = await upsertCampaign(id, input);
  if (!res.ok) return res;

  await prisma.campaign.update({
    where: { id: res.data.id },
    data: { status: "draft", scheduledAt: null },
  });

  revalidatePath("/campaigns");
  revalidatePath(`/campaigns/${res.data.id}/edit`);
  return res;
}

// ── Schedule for later ───────────────────────────────────────────────────────────
export async function scheduleCampaign(
  id: string | null,
  input: CampaignInput,
  scheduledAtIso: string,
): Promise<Result<{ id: string }>> {
  await requireAdmin();

  if (input.listIds.length === 0) {
    return fail("Pick at least one target list before scheduling.");
  }
  const when = new Date(scheduledAtIso);
  if (Number.isNaN(when.getTime())) return fail("Choose a valid date and time to schedule.");
  if (when.getTime() <= Date.now()) return fail("Schedule a time in the future.");

  const res = await upsertCampaign(id, input);
  if (!res.ok) return res;

  await prisma.campaign.update({
    where: { id: res.data.id },
    data: { status: "scheduled", scheduledAt: when },
  });

  revalidatePath("/campaigns");
  revalidatePath(`/campaigns/${res.data.id}/edit`);
  return res;
}

// ── Send now (enqueue immediately) ───────────────────────────────────────────────
export async function sendCampaignNow(
  id: string | null,
  input: CampaignInput,
): Promise<Result<{ id: string; queued: number; skipped: number }>> {
  await requireAdmin();

  if (input.listIds.length === 0) {
    return fail("Pick at least one target list before sending.");
  }

  const res = await upsertCampaign(id, input);
  if (!res.ok) return res;

  try {
    // Shared enqueue primitive: creates campaign_sends rows (queue ledger with
    // attempts / last_error / next_attempt_at) and flips status -> sending.
    const materialized = await materializeCampaignSends(res.data.id);
    revalidatePath("/campaigns");
    revalidatePath(`/campaigns/${res.data.id}/report`);
    return {
      ok: true,
      data: { id: res.data.id, queued: materialized.queued, skipped: materialized.skipped },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to enqueue the campaign.";
    return fail(msg);
  }
}
