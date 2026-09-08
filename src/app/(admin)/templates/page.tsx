// SCREEN 8 — Templates list (table of templates). CRUD.
import { prisma } from "@/lib/db";
import type { TemplateRow } from "./types";
import { TemplatesClient } from "./TemplatesClient";

export const dynamic = "force-dynamic";

export default async function TemplatesPage() {
  const templates = await prisma.template.findMany({
    orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
  });

  const initialTemplates: TemplateRow[] = templates.map((t) => ({
    id: t.id,
    name: t.name,
    type: t.type,
    subject: t.subject,
    bodyHtml: t.bodyHtml,
    bodyText: t.bodyText,
    isDefault: t.isDefault,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  }));

  return <TemplatesClient initialTemplates={initialTemplates} />;
}
