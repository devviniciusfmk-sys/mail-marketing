// SCREEN 9 — Template editor (edit). COMPLEX.
import { notFound } from "next/navigation";
import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { getTemplate } from "../../actions";
import { TemplateEditor } from "../../_TemplateEditor";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function TemplateEditPage({ params: pendingParams }: Props) {
  const params = await pendingParams;
  const result = await getTemplate(params.id);
  if (!result.ok) notFound();

  const template = result.data;

  return (
    <>
      <PageHeader
        title={template.name}
        subtitle="Edit the HTML wrapper, merge placeholders, and default settings."
        actions={
          <Link href="/templates" className="ui-btn ui-btn--secondary">
            ← Back to templates
          </Link>
        }
      />
      <TemplateEditor mode="edit" template={template} />
    </>
  );
}
