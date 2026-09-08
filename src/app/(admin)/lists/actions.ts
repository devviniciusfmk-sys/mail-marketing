"use server";

import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { LIST_TYPE, LIST_OPT_IN, LIST_MEMBER_STATUS } from "@/lib/enums";
import { revalidatePath } from "next/cache";
import type { ListRow, MemberRow, ContactRow, MemberCounts } from "./types";

type Ok<T> = { ok: true; data: T };
type Fail = { ok: false; error: string };
export type Result<T> = Ok<T> | Fail;

function fail(msg: string): Fail {
  return { ok: false, error: msg };
}

// ── listLists ────────────────────────────────────────────────────────────────

export async function listLists(): Promise<Result<{ items: ListRow[] }>> {
  try {
    await requireAdmin();
    const lists = await prisma.list.findMany({ orderBy: { createdAt: "desc" } });

    const grouped = lists.length > 0
      ? await prisma.listMember.groupBy({
          by: ["listId", "status"],
          _count: { id: true },
          where: { listId: { in: lists.map((l) => l.id) } },
        })
      : [];

    const countMap = new Map<string, Record<string, number>>();
    for (const mc of grouped) {
      if (!countMap.has(mc.listId)) countMap.set(mc.listId, {});
      countMap.get(mc.listId)![mc.status] = mc._count.id;
    }

    const items: ListRow[] = lists.map((list) => {
      const c = countMap.get(list.id) ?? {};
      const memberCounts: MemberCounts = {
        confirmed: c.confirmed ?? 0,
        unconfirmed: c.unconfirmed ?? 0,
        unsubscribed: c.unsubscribed ?? 0,
        total: Object.values(c).reduce((a, b) => a + b, 0),
      };
      return {
        id: list.id,
        name: list.name,
        description: list.description,
        type: list.type,
        optIn: list.optIn,
        tags: list.tags,
        createdAt: list.createdAt.toISOString(),
        updatedAt: list.updatedAt.toISOString(),
        memberCounts,
      };
    });

    return { ok: true, data: { items } };
  } catch (err) {
    return fail(err instanceof Error ? err.message : "Failed to load lists.");
  }
}

// ── createList ───────────────────────────────────────────────────────────────

const createListSchema = z.object({
  name: z.string().min(1, "Name is required.").max(200),
  description: z.string().max(2000).optional(),
  type: z.enum(LIST_TYPE).optional(),
  tags: z.array(z.string()).optional(),
});

export async function createList(input: unknown): Promise<Result<{ id: string }>> {
  try {
    await requireAdmin();
    const parsed = createListSchema.safeParse(input);
    if (!parsed.success) return fail(parsed.error.issues[0].message);
    const { name, description, type, tags } = parsed.data;
    const list = await prisma.list.create({
      data: {
        name,
        description: description ?? null,
        type: type ?? "private",
        optIn: "single",
        tags: tags ?? [],
      },
    });
    revalidatePath("/lists");
    return { ok: true, data: { id: list.id } };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to create list.";
    if (/Unique|P2002/.test(msg)) return fail("A list with that name already exists.");
    return fail(msg);
  }
}

// ── updateList ───────────────────────────────────────────────────────────────

const updateListSchema = z.object({
  name: z.string().min(1, "Name is required.").max(200).optional(),
  description: z.string().max(2000).nullable().optional(),
  type: z.enum(LIST_TYPE).optional(),
  tags: z.array(z.string()).optional(),
});

export async function updateList(id: string, input: unknown): Promise<Result<{ id: string }>> {
  try {
    await requireAdmin();
    const parsed = updateListSchema.safeParse(input);
    if (!parsed.success) return fail(parsed.error.issues[0].message);
    const { name, description, type, tags } = parsed.data;
    await prisma.list.update({
      where: { id },
      data: {
        ...(name !== undefined ? { name } : {}),
        ...(description !== undefined ? { description } : {}),
        ...(type ? { type } : {}),
        ...(tags !== undefined ? { tags } : {}),
      },
    });
    revalidatePath("/lists");
    revalidatePath(`/lists/${id}`);
    return { ok: true, data: { id } };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to update list.";
    if (/P2025|not found/i.test(msg)) return fail("List not found.");
    return fail(msg);
  }
}

// ── deleteList ────────────────────────────────────────────────────────────────

export async function deleteList(id: string): Promise<Result<null>> {
  try {
    await requireAdmin();
    await prisma.list.delete({ where: { id } });
    revalidatePath("/lists");
    return { ok: true, data: null };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to delete list.";
    if (/P2025|not found/i.test(msg)) return fail("List not found.");
    return fail(msg);
  }
}

// ── getListMembers ────────────────────────────────────────────────────────────

export async function getListMembers(
  listId: string,
  page: number,
  pageSize: number,
  statusFilter?: string,
): Promise<Result<{ items: MemberRow[]; total: number; page: number; pageSize: number }>> {
  try {
    await requireAdmin();
    const where = {
      listId,
      ...(statusFilter && LIST_MEMBER_STATUS.includes(statusFilter as never)
        ? { status: statusFilter }
        : {}),
    };

    const [raw, total] = await Promise.all([
      prisma.listMember.findMany({
        where,
        include: { contact: { select: { id: true, email: true, name: true, status: true } } },
        orderBy: { subscribedAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.listMember.count({ where }),
    ]);

    const items: MemberRow[] = raw.map((m) => ({
      id: m.id,
      listId: m.listId,
      contactId: m.contactId,
      status: m.status,
      subscribedAt: m.subscribedAt.toISOString(),
      unsubscribedAt: m.unsubscribedAt?.toISOString() ?? null,
      contact: m.contact,
    }));

    return { ok: true, data: { items, total, page, pageSize } };
  } catch (err) {
    return fail(err instanceof Error ? err.message : "Failed to load members.");
  }
}

// ── addMember ─────────────────────────────────────────────────────────────────

export async function addMember(listId: string, contactId: string): Promise<Result<{ id: string }>> {
  try {
    await requireAdmin();
    const member = await prisma.listMember.upsert({
      where: { contactId_listId: { contactId, listId } },
      update: { status: "confirmed", unsubscribedAt: null },
      create: { contactId, listId, status: "confirmed" },
    });
    revalidatePath(`/lists/${listId}`);
    return { ok: true, data: { id: member.id } };
  } catch (err) {
    return fail(err instanceof Error ? err.message : "Failed to add member.");
  }
}

// ── removeMember ──────────────────────────────────────────────────────────────

export async function removeMember(memberId: string, listId: string): Promise<Result<null>> {
  try {
    await requireAdmin();
    await prisma.listMember.delete({ where: { id: memberId } });
    revalidatePath(`/lists/${listId}`);
    return { ok: true, data: null };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to remove member.";
    if (/P2025|not found/i.test(msg)) return fail("Member not found.");
    return fail(msg);
  }
}

// ── updateMemberStatus ────────────────────────────────────────────────────────

export async function updateMemberStatus(
  memberId: string,
  status: string,
  listId: string,
): Promise<Result<{ id: string }>> {
  try {
    await requireAdmin();
    const parsed = z.enum(LIST_MEMBER_STATUS).safeParse(status);
    if (!parsed.success) return fail("Invalid status.");
    await prisma.listMember.update({
      where: { id: memberId },
      data: {
        status: parsed.data,
        unsubscribedAt: parsed.data === "unsubscribed" ? new Date() : null,
      },
    });
    revalidatePath(`/lists/${listId}`);
    return { ok: true, data: { id: memberId } };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to update status.";
    if (/P2025|not found/i.test(msg)) return fail("Member not found.");
    return fail(msg);
  }
}

// ── searchContacts ────────────────────────────────────────────────────────────

export async function searchContacts(
  query: string,
  listId: string,
): Promise<Result<{ contacts: ContactRow[] }>> {
  try {
    await requireAdmin();
    const q = query.trim();
    if (!q) return { ok: true, data: { contacts: [] } };

    const existing = await prisma.listMember.findMany({
      where: { listId },
      select: { contactId: true },
    });
    const existingIds = new Set(existing.map((m) => m.contactId));

    const contacts = await prisma.contact.findMany({
      where: {
        OR: [
          { email: { contains: q, mode: "insensitive" } },
          { name: { contains: q, mode: "insensitive" } },
        ],
      },
      select: { id: true, email: true, name: true, status: true },
      take: 15,
      orderBy: { email: "asc" },
    });

    return {
      ok: true,
      data: {
        contacts: contacts
          .filter((c) => !existingIds.has(c.id))
          .map((c) => ({ id: c.id, email: c.email, name: c.name, status: c.status })),
      },
    };
  } catch (err) {
    return fail(err instanceof Error ? err.message : "Search failed.");
  }
}

// Re-export types so client files can import from this module
export type { ListRow, MemberRow, ContactRow, MemberCounts };
