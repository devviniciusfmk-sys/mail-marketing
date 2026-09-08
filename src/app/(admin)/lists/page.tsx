// SCREEN 6 — Lists index: table of lists with member counts by status. CRUD.
import { prisma } from "@/lib/db";
import type { ListRow, MemberCounts } from "./types";
import { ListsClient } from "./ListsClient";

export const dynamic = "force-dynamic";

export default async function ListsPage() {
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

  const initialLists: ListRow[] = lists.map((list) => {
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

  return <ListsClient initialLists={initialLists} />;
}
