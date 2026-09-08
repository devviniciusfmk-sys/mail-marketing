// SCREEN 7 — List detail: settings + members + add/remove. CRUD.
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import type { ListRow, MemberRow, MemberCounts } from "../types";
import { ListDetailClient } from "./ListDetailClient";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 20;

export default async function ListDetailPage({ params: pendingParams }: { params: Promise<{ id: string }> }) {
  const params = await pendingParams;
  const list = await prisma.list.findUnique({ where: { id: params.id } });
  if (!list) notFound();

  const grouped = await prisma.listMember.groupBy({
    by: ["status"],
    _count: { id: true },
    where: { listId: params.id },
  });

  const c: Record<string, number> = {};
  for (const mc of grouped) c[mc.status] = mc._count.id;

  const memberCounts: MemberCounts = {
    confirmed: c.confirmed ?? 0,
    unconfirmed: c.unconfirmed ?? 0,
    unsubscribed: c.unsubscribed ?? 0,
    total: Object.values(c).reduce((a, b) => a + b, 0),
  };

  const listRow: ListRow = {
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

  const [rawMembers, totalMembers] = await Promise.all([
    prisma.listMember.findMany({
      where: { listId: params.id },
      include: { contact: { select: { id: true, email: true, name: true, status: true } } },
      orderBy: { subscribedAt: "desc" },
      take: PAGE_SIZE,
    }),
    prisma.listMember.count({ where: { listId: params.id } }),
  ]);

  const initialMembers: MemberRow[] = rawMembers.map((m) => ({
    id: m.id,
    listId: m.listId,
    contactId: m.contactId,
    status: m.status,
    subscribedAt: m.subscribedAt.toISOString(),
    unsubscribedAt: m.unsubscribedAt?.toISOString() ?? null,
    contact: m.contact,
  }));

  return (
    <ListDetailClient
      list={listRow}
      initialMembers={initialMembers}
      initialTotal={totalMembers}
      pageSize={PAGE_SIZE}
    />
  );
}
