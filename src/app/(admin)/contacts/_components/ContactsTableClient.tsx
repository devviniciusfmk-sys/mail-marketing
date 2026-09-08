"use client";

import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useTransition, useState } from "react";
import Link from "next/link";
import {
  Table,
  SortableTh,
  RowActions,
  IconButton,
  StatusPill,
  Pagination,
  Modal,
  Button,
  useToast,
} from "@/components/ui";
import type { SortDirection } from "@/components/ui";
import type { ContactStatus } from "@/lib/enums";
import { deleteContact } from "../actions";

export interface ContactRow {
  id: string;
  email: string;
  name: string | null;
  status: ContactStatus;
  createdAt: Date | string;
  _count: { memberships: number };
}

interface Props {
  items: ContactRow[];
  total: number;
  page: number;
  pageSize: number;
}

export function ContactsTableClient({ items, total, page, pageSize }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [, startTransition] = useTransition();
  const toast = useToast();

  const [deleteTarget, setDeleteTarget] = useState<ContactRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const sortField = params.get("sort") ?? "createdAt";
  const sortDir = (params.get("dir") ?? "desc") as SortDirection;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));

  function push(overrides: Record<string, string>) {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(overrides)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    startTransition(() => router.push(`${pathname}?${next.toString()}`));
  }

  function handleSort(field: string) {
    if (sortField === field) {
      push({ sort: field, dir: sortDir === "asc" ? "desc" : "asc", page: "1" });
    } else {
      push({ sort: field, dir: "asc", page: "1" });
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    const res = await deleteContact(deleteTarget.id);
    setDeleting(false);
    setDeleteTarget(null);
    if (res.ok) {
      toast.success("Contact deleted.", deleteTarget.email);
    } else {
      toast.error("Delete failed.", res.error);
    }
  }

  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <>
      <Table>
        <thead>
          <tr>
            <SortableTh
              active={sortField === "name"}
              direction={sortField === "name" ? sortDir : "asc"}
              onSort={() => handleSort("name")}
            >
              Name / Email
            </SortableTh>
            <SortableTh
              active={sortField === "status"}
              direction={sortField === "status" ? sortDir : "asc"}
              onSort={() => handleSort("status")}
            >
              Status
            </SortableTh>
            <th>Lists</th>
            <SortableTh
              active={sortField === "createdAt"}
              direction={sortField === "createdAt" ? sortDir : "desc"}
              onSort={() => handleSort("createdAt")}
            >
              Added
            </SortableTh>
            <th className="ui-td--actions">Actions</th>
          </tr>
        </thead>
        <tbody>
          {items.length === 0 && (
            <tr>
              <td colSpan={5} style={{ textAlign: "center", padding: "var(--space-10)", color: "var(--color-text-muted)" }}>
                No contacts found.
              </td>
            </tr>
          )}
          {items.map((c) => (
            <tr key={c.id}>
              <td>
                <div style={{ fontWeight: 500, color: "var(--color-text-primary)" }}>
                  <Link href={`/contacts/${c.id}`} style={{ color: "inherit", textDecoration: "none" }}>
                    {c.name ?? <span style={{ color: "var(--color-text-muted)" }}>—</span>}
                  </Link>
                </div>
                <div style={{ fontSize: "var(--text-xs)", color: "var(--color-text-secondary)", marginTop: 2 }}>
                  {c.email}
                </div>
              </td>
              <td>
                <StatusPill status={c.status} />
              </td>
              <td className="ui-table__num">{c._count.memberships}</td>
              <td style={{ color: "var(--color-text-secondary)", fontSize: "var(--text-xs)" }}>
                {new Date(c.createdAt).toLocaleDateString()}
              </td>
              <td className="ui-td--actions">
                <RowActions>
                  <IconButton label="Edit contact" onClick={() => router.push(`/contacts/${c.id}`)}>
                    ✏️
                  </IconButton>
                  <IconButton label="Delete contact" tone="danger" onClick={() => setDeleteTarget(c)}>
                    🗑️
                  </IconButton>
                </RowActions>
              </td>
            </tr>
          ))}
        </tbody>
      </Table>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "var(--space-4)" }}>
        <Pagination
          page={page}
          pageCount={pageCount}
          onPageChange={(p) => push({ page: String(p) })}
          info={total > 0 ? `${from}–${to} of ${total.toLocaleString()}` : "0 contacts"}
        />
      </div>

      <Modal
        open={!!deleteTarget}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Delete contact?"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="danger" onClick={handleDelete} disabled={deleting}>
              {deleting ? "Deleting…" : "Delete"}
            </Button>
          </>
        }
      >
        <p>
          This will permanently delete <strong>{deleteTarget?.email}</strong> and all their list
          memberships. This cannot be undone.
        </p>
      </Modal>
    </>
  );
}
