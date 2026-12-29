// Template editor page (create mode).
// HTML editor with merge placeholders + {{ content }} slot; set default.
import { PageHeader } from "@/components/ui";
import { TemplateEditor } from "../_TemplateEditor";

export const dynamic = "force-dynamic";

export default function TemplateNewPage() {
  return (
    <>
      <PageHeader
        title="New template"
        subtitle="Design a reusable HTML wrapper with merge placeholders and a content slot."
      />
      <TemplateEditor mode="new" />
    </>
  );
}
