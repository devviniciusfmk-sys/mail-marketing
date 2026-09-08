"use server";

import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { TEMPLATE_TYPE } from "@/lib/enums";
import { revalidatePath } from "next/cache";
import type { TemplateRow } from "./types";

type Ok<T> = { ok: true; data: T };
type Fail = { ok: false; error: string };
export type Result<T> = Ok<T> | Fail;

function fail(msg: string): Fail {
  return { ok: false, error: msg };
}

function toRow(t: {
  id: string;
  name: string;
  type: string;
  subject: string | null;
  bodyHtml: string;
  bodyText: string | null;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}): TemplateRow {
  return {
    id: t.id,
    name: t.name,
    type: t.type,
    subject: t.subject,
    bodyHtml: t.bodyHtml,
    bodyText: t.bodyText,
    isDefault: t.isDefault,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  };
}

// ── listTemplates ─────────────────────────────────────────────────────────────

export async function listTemplates(): Promise<Result<{ items: TemplateRow[] }>> {
  try {
    await requireAdmin();
    const templates = await prisma.template.findMany({
      orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
    });
    return { ok: true, data: { items: templates.map(toRow) } };
  } catch (err) {
    return fail(err instanceof Error ? err.message : "Failed to load templates.");
  }
}

// ── getTemplate ───────────────────────────────────────────────────────────────

export async function getTemplate(id: string): Promise<Result<TemplateRow>> {
  try {
    await requireAdmin();
    const template = await prisma.template.findUnique({ where: { id } });
    if (!template) return fail("Template not found.");
    return { ok: true, data: toRow(template) };
  } catch (err) {
    return fail(err instanceof Error ? err.message : "Failed to load template.");
  }
}

// ── createTemplate ────────────────────────────────────────────────────────────

const createTemplateSchema = z.object({
  name: z.string().min(1, "Name is required.").max(200),
  type: z.enum(TEMPLATE_TYPE).optional(),
  subject: z.string().max(500).nullish(),
  bodyHtml: z.string().min(1, "Template body is required."),
  bodyText: z.string().nullish(),
  isDefault: z.boolean().optional(),
});

export async function createTemplate(input: unknown): Promise<Result<{ id: string }>> {
  try {
    await requireAdmin();
    const parsed = createTemplateSchema.safeParse(input);
    if (!parsed.success) return fail(parsed.error.issues[0].message);
    const { name, type, subject, bodyHtml, bodyText, isDefault } = parsed.data;

    const template = await prisma.$transaction(async (tx) => {
      if (isDefault) {
        await tx.template.updateMany({ where: { isDefault: true }, data: { isDefault: false } });
      }
      return tx.template.create({
        data: {
          name,
          type: type ?? "campaign",
          subject: subject ?? null,
          bodyHtml,
          bodyText: bodyText ?? null,
          isDefault: isDefault ?? false,
        },
      });
    });

    revalidatePath("/templates");
    return { ok: true, data: { id: template.id } };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to create template.";
    if (/Unique|P2002/.test(msg)) return fail("A template with that name already exists.");
    return fail(msg);
  }
}

// ── updateTemplate ────────────────────────────────────────────────────────────

const updateTemplateSchema = z.object({
  name: z.string().min(1, "Name is required.").max(200).optional(),
  type: z.enum(TEMPLATE_TYPE).optional(),
  subject: z.string().max(500).nullable().optional(),
  bodyHtml: z.string().min(1, "Template body is required.").optional(),
  bodyText: z.string().nullable().optional(),
  isDefault: z.boolean().optional(),
});

export async function updateTemplate(id: string, input: unknown): Promise<Result<{ id: string }>> {
  try {
    await requireAdmin();
    const parsed = updateTemplateSchema.safeParse(input);
    if (!parsed.success) return fail(parsed.error.issues[0].message);
    const { name, type, subject, bodyHtml, bodyText, isDefault } = parsed.data;

    await prisma.$transaction(async (tx) => {
      if (isDefault) {
        await tx.template.updateMany({
          where: { isDefault: true, id: { not: id } },
          data: { isDefault: false },
        });
      }
      await tx.template.update({
        where: { id },
        data: {
          ...(name !== undefined ? { name } : {}),
          ...(type ? { type } : {}),
          ...(subject !== undefined ? { subject } : {}),
          ...(bodyHtml !== undefined ? { bodyHtml } : {}),
          ...(bodyText !== undefined ? { bodyText } : {}),
          ...(isDefault !== undefined ? { isDefault } : {}),
        },
      });
    });

    revalidatePath("/templates");
    revalidatePath(`/templates/${id}/edit`);
    return { ok: true, data: { id } };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to update template.";
    if (/P2025|not found/i.test(msg)) return fail("Template not found.");
    if (/Unique|P2002/.test(msg)) return fail("A template with that name already exists.");
    return fail(msg);
  }
}

// ── deleteTemplate ────────────────────────────────────────────────────────────

export async function deleteTemplate(id: string): Promise<Result<null>> {
  try {
    await requireAdmin();
    await prisma.template.delete({ where: { id } });
    revalidatePath("/templates");
    return { ok: true, data: null };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to delete template.";
    if (/P2025|not found/i.test(msg)) return fail("Template not found.");
    if (/P2003|Foreign key/i.test(msg))
      return fail("This template is used by one or more campaigns and cannot be deleted.");
    return fail(msg);
  }
}

// ── setDefaultTemplate ────────────────────────────────────────────────────────

export async function setDefaultTemplate(id: string): Promise<Result<{ id: string }>> {
  try {
    await requireAdmin();
    await prisma.$transaction(async (tx) => {
      await tx.template.updateMany({
        where: { isDefault: true, id: { not: id } },
        data: { isDefault: false },
      });
      await tx.template.update({ where: { id }, data: { isDefault: true } });
    });
    revalidatePath("/templates");
    return { ok: true, data: { id } };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to set default template.";
    if (/P2025|not found/i.test(msg)) return fail("Template not found.");
    return fail(msg);
  }
}

// Re-export types so client files can import from this module.
export type { TemplateRow };
