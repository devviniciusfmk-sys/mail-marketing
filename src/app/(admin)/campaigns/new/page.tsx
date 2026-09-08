// SCREEN 11 — Campaign editor / compose (create). COMPLEX crown screen.
// Server component: loads the target-list + template options (read-only via prisma)
// and renders the client <CampaignEditor> in create mode. A new campaign starts as
// a draft; the editor's server actions (mutations.ts) handle draft/schedule/send.
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { CampaignEditor } from "@/components/campaign-editor/CampaignEditor";
import type {
  CampaignEditorData,
  ListOption,
  TemplateOption,
} from "@/components/campaign-editor/types";

export const dynamic = "force-dynamic";

export default async function CampaignNewPage() {
  const [lists, templates] = await Promise.all([
    prisma.list.findMany({
      orderBy: { name: "asc" },
      include: { _count: { select: { members: true } } },
    }),
    prisma.template.findMany({ orderBy: [{ isDefault: "desc" }, { name: "asc" }] }),
  ]);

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

  const defaultTemplate = templates.find((t) => t.isDefault);
  const data: CampaignEditorData = {
    id: null,
    name: "",
    subject: "",
    fromName: "",
    fromEmail: "",
    templateId: defaultTemplate?.id ?? null,
    bodyHtml: "",
    bodyText: "",
    contentType: "html",
    trackOpens: true,
    trackClicks: true,
    status: "draft",
    scheduledAt: null,
    listIds: [],
  };

  return (
    <>
      <PageHeader
        title="New campaign"
        subtitle="Compose your message, pick an audience, then schedule or send."
      />
      <CampaignEditor data={data} lists={listOptions} templates={templateOptions} />
    </>
  );
}
