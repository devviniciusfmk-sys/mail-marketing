// SCREEN 11 — Campaign editor / compose (edit). COMPLEX crown screen.
// Server component: loads the campaign + list/template options via prisma and
// renders the client <CampaignEditor> pre-filled. Editing is locked once the
// campaign leaves draft/scheduled (the editor shows a read-only notice; the
// server actions in mutations.ts re-enforce the guard).
import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { PageHeader, Button } from "@/components/ui";
import type { CampaignStatus, CampaignContentType } from "@/lib/enums";
import { CampaignEditor } from "@/components/campaign-editor/CampaignEditor";
import type {
  CampaignEditorData,
  ListOption,
  TemplateOption,
} from "@/components/campaign-editor/types";

export const dynamic = "force-dynamic";

const REPORT_STATUSES: CampaignStatus[] = ["sending", "sent", "paused", "failed"];

export default async function CampaignEditPage({ params: pendingParams }: { params: Promise<{ id: string }> }) {
  const params = await pendingParams;
  const [campaign, lists, templates] = await Promise.all([
    prisma.campaign.findUnique({
      where: { id: params.id },
      include: { campaignLists: { select: { listId: true } } },
    }),
    prisma.list.findMany({
      orderBy: { name: "asc" },
      include: { _count: { select: { members: true } } },
    }),
    prisma.template.findMany({ orderBy: [{ isDefault: "desc" }, { name: "asc" }] }),
  ]);

  if (!campaign) notFound();

  const listOptions: ListOption[] = lists.map((l) => ({
    id: l.id,
    name: l.name,
    memberCount: l._count.members,
  }));
  const templateOptions: TemplateOption[] = templates.map((t) => ({
    id: t.id,
    name: t.name,
    isDefault: t.isDefault,
    bodyHtml: t.bodyHtml,
  }));

  const status = campaign.status as CampaignStatus;
  const data: CampaignEditorData = {
    id: campaign.id,
    name: campaign.name,
    subject: campaign.subject,
    fromName: campaign.fromName ?? "",
    fromEmail: campaign.fromEmail ?? "",
    templateId: campaign.templateId,
    bodyHtml: campaign.bodyHtml,
    bodyText: campaign.bodyText ?? "",
    contentType: campaign.contentType as CampaignContentType,
    trackOpens: campaign.trackOpens,
    trackClicks: campaign.trackClicks,
    status,
    scheduledAt: campaign.scheduledAt ? campaign.scheduledAt.toISOString() : null,
    listIds: campaign.campaignLists.map((cl) => cl.listId),
  };

  return (
    <>
      <PageHeader
        title={`Edit: ${campaign.name}`}
        subtitle="Update content, audience, and delivery before this campaign sends."
        actions={
          REPORT_STATUSES.includes(status) ? (
            <div className="ui-page-header__actions">
              <Link href={`/campaigns/${campaign.id}/report`}>
                <Button variant="secondary">Report</Button>
              </Link>
            </div>
          ) : undefined
        }
      />
      <CampaignEditor data={data} lists={listOptions} templates={templateOptions} />
    </>
  );
}
