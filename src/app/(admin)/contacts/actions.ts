"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { generateToken } from "@/lib/tokens";
import { CONTACT_STATUS } from "@/lib/enums";
import type { ContactStatus } from "@/lib/enums";
import type { Prisma } from "@prisma/client";

// ── helpers ──────────────────────────────────────────────────────────────────

function ok<T>(data: T): { ok: true; data: T } {
  return { ok: true, data };
}
function err(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

// ── listContacts ──────────────────────────────────────────────────────────────

export interface ListContactsInput {
  search?: string;
  status?: string;
  listId?: string;
  page?: number;
  pageSize?: number;
}

export async function listContacts(input: ListContactsInput = {}) {
  await requireAdmin();
  const { search, status, listId, page = 1, pageSize = 50 } = input;

  const where: Prisma.ContactWhereInput = {};
  if (search?.trim()) {
    where.OR = [
      { email: { contains: search.trim(), mode: "insensitive" } },
      { name: { contains: search.trim(), mode: "insensitive" } },
    ];
  }
  if (status && CONTACT_STATUS.includes(status as ContactStatus)) {
    where.status = status as ContactStatus;
  }
  if (listId) where.memberships = { some: { listId } };

  const safePage = Math.max(1, page);
  const safePageSize = Math.min(200, Math.max(1, pageSize));

  const [items, total] = await Promise.all([
    prisma.contact.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (safePage - 1) * safePageSize,
      take: safePageSize,
      select: {
        id: true,
        email: true,
        name: true,
        status: true,
        createdAt: true,
        _count: { select: { memberships: true } },
      },
    }),
    prisma.contact.count({ where }),
  ]);

  return ok({ items, total, page: safePage, pageSize: safePageSize });
}

// ── getContact ────────────────────────────────────────────────────────────────

export async function getContact(id: string) {
  await requireAdmin();
  const contact = await prisma.contact.findUnique({
    where: { id },
    include: {
      memberships: {
        include: { list: { select: { id: true, name: true } } },
        orderBy: { subscribedAt: "desc" },
      },
      events: { orderBy: { occurredAt: "desc" }, take: 50 },
    },
  });
  if (!contact) return err("Contact not found.");
  return ok(contact);
}

// ── createContact ─────────────────────────────────────────────────────────────

const createSchema = z.object({
  email: z.string().email("Invalid email address."),
  name: z.string().max(200).nullish(),
  status: z.enum(CONTACT_STATUS).optional(),
  attributes: z.string().optional(), // raw JSON string from form
  listIds: z.array(z.string().uuid()).optional(),
});

export type CreateContactState = { ok: false; error: string; fields?: Record<string, string> } | { ok: true };

export async function createContact(_prev: CreateContactState, formData: FormData): Promise<CreateContactState> {
  await requireAdmin();

  const raw = {
    email: formData.get("email") as string,
    name: formData.get("name") as string,
    status: (formData.get("status") as string) || undefined,
    attributes: formData.get("attributes") as string,
    listIds: (formData.getAll("listIds") as string[]).filter(Boolean),
  };

  const parsed = createSchema.safeParse(raw);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0]?.toString() ?? "form";
      fields[key] = issue.message;
    }
    return { ok: false, error: "Please fix the errors below.", fields };
  }

  const { email, name, status, attributes, listIds } = parsed.data;

  let parsedAttrs: Record<string, unknown> = {};
  if (attributes?.trim()) {
    try {
      parsedAttrs = JSON.parse(attributes);
    } catch {
      return { ok: false, error: "Attributes must be valid JSON." };
    }
  }

  try {
    await prisma.contact.create({
      data: {
        email: email.trim().toLowerCase(),
        name: name ?? null,
        status: status ?? "enabled",
        attributes: parsedAttrs as Prisma.InputJsonValue,
        unsubscribeToken: generateToken(),
        trackingToken: generateToken(),
        memberships: listIds?.length
          ? { create: listIds.map((listId) => ({ listId, status: "confirmed" as const })) }
          : undefined,
      },
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    if (msg.includes("Unique constraint") || msg.includes("unique")) {
      return { ok: false, error: "A contact with that email already exists." };
    }
    return { ok: false, error: "Failed to create contact. Please try again." };
  }

  revalidatePath("/contacts");
  redirect("/contacts");
}

// ── updateContact ─────────────────────────────────────────────────────────────

const updateSchema = z.object({
  email: z.string().email("Invalid email address.").optional(),
  name: z.string().max(200).nullish(),
  status: z.enum(CONTACT_STATUS).optional(),
  attributes: z.string().optional(),
});

export type UpdateContactState = { ok: false; error: string; fields?: Record<string, string> } | { ok: true };

export async function updateContact(id: string, _prev: UpdateContactState, formData: FormData): Promise<UpdateContactState> {
  await requireAdmin();

  const raw = {
    email: (formData.get("email") as string) || undefined,
    name: formData.get("name") as string,
    status: (formData.get("status") as string) || undefined,
    attributes: formData.get("attributes") as string,
  };

  const parsed = updateSchema.safeParse(raw);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0]?.toString() ?? "form";
      fields[key] = issue.message;
    }
    return { ok: false, error: "Please fix the errors below.", fields };
  }

  const { email, name, status, attributes } = parsed.data;

  let parsedAttrs: Record<string, unknown> | undefined;
  if (attributes?.trim()) {
    try {
      parsedAttrs = JSON.parse(attributes);
    } catch {
      return { ok: false, error: "Attributes must be valid JSON." };
    }
  }

  try {
    await prisma.contact.update({
      where: { id },
      data: {
        ...(email ? { email: email.trim().toLowerCase() } : {}),
        ...(name !== undefined ? { name: name || null } : {}),
        ...(status ? { status } : {}),
        ...(parsedAttrs !== undefined ? { attributes: parsedAttrs as Prisma.InputJsonValue } : {}),
      },
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    if (msg.includes("Unique constraint") || msg.includes("unique")) {
      return { ok: false, error: "A contact with that email already exists." };
    }
    if (msg.includes("Record to update not found")) {
      return { ok: false, error: "Contact not found." };
    }
    return { ok: false, error: "Failed to update contact. Please try again." };
  }

  revalidatePath("/contacts");
  revalidatePath(`/contacts/${id}`);
  return { ok: true };
}

// ── deleteContact ─────────────────────────────────────────────────────────────

export async function deleteContact(id: string): Promise<{ ok: boolean; error?: string }> {
  await requireAdmin();
  try {
    await prisma.contact.delete({ where: { id } });
  } catch {
    return { ok: false, error: "Failed to delete contact." };
  }
  revalidatePath("/contacts");
  return { ok: true };
}

// ── listLists (for form selects) ──────────────────────────────────────────────

export async function listAllLists() {
  await requireAdmin();
  return prisma.list.findMany({
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
}
