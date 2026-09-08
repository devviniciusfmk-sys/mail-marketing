"use client";

import { useState, useTransition, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  PageHeader,
  Table,
  SortableTh,
  RowActions,
  IconButton,
  Badge,
  Modal,
  Button,
  FormField,
  Input,
  Textarea,
  Select,
  EmptyState,
  Spinner,
  useToast,
} from "@/components/ui";
import type { SortDirection } from "@/components/ui";
import { createList, updateList, deleteList } from "./actions";
import type { ListRow } from "./types";

type SortKey = "name" | "type" | "total" | "createdAt";

type ListForm = {
  name: string;
  description: string;
  type: "public" | "private";
  tags: string;
};

const EMPTY_FORM: ListForm = { name: "", description: "", type: "private", tags: "" };

function toForm(list: ListRow): ListForm {
  return {
    name: list.name,
    description: list.description ?? "",
    type: list.type as "public" | "private",
    tags: list.tags.join(", "),
  };
}

function parseTags(raw: string): string[] {
  return raw
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
}

export function ListsClient({ initialLists }: { initialLists: ListRow[] }) {
  const router = useRouter();
  const toast = useToast();
  const [isPending, startTransition] = useTransition();

  const [sortKey, setSortKey] = useState<SortKey>("createdAt");
  const [sortDir, setSortDir] = useState<SortDirection>("desc");

  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<ListRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ListRow | null>(null);

  const [form, setForm] = useState<ListForm>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  }

  const sorted = useMemo(() => {
    return [...initialLists].sort((a, b) => {
      let cmp = 0;
      if (sortKey === "name") cmp = a.name.localeCompare(b.name);
      else if (sortKey === "type") cmp = a.type.localeCompare(b.type);
      else if (sortKey === "total") cmp = a.memberCounts.total - b.memberCounts.total;
      else cmp = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [initialLists, sortKey, sortDir]);

  function openCreate() {
    setForm(EMPTY_FORM);
    setFormError(null);
    setCreateOpen(true);
  }

  function openEdit(list: ListRow) {
    setForm(toForm(list));
    setFormError(null);
    setEditTarget(list);
  }

  function closeForm() {
    setCreateOpen(false);
    setEditTarget(null);
  }

  function handleCreate() {
    if (!form.name.trim()) {
      setFormError("Name is required.");
      return;
    }
    setFormError(null);
    startTransition(async () => {
      const res = await createList({
        name: form.name.trim(),
        description: form.description.trim() || undefined,
        type: form.type,
        tags: parseTags(form.tags),
      });
      if (res.ok) {
        toast.success("List created", `"${form.name.trim()}" has been created.`);
        closeForm();
        router.refresh();
      } else {
        setFormError(res.error);
      }
    });
  }

  function handleEdit() {
    if (!editTarget) return;
    if (!form.name.trim()) {
      setFormError("Name is required.");
      return;
    }
    setFormError(null);
    startTransition(async () => {
      const res = await updateList(editTarget.id, {
        name: form.name.trim(),
        description: form.description.trim() || null,
        type: form.type,
        tags: parseTags(form.tags),
      });
      if (res.ok) {
        toast.success("List updated", `"${form.name.trim()}" has been updated.`);
        closeForm();
        router.refresh();
      } else {
        setFormError(res.error);
      }
    });
  }

  function handleDelete() {
    if (!deleteTarget) return;
    const name = deleteTarget.name;
    startTransition(async () => {
      const res = await deleteList(deleteTarget.id);
      if (res.ok) {
        toast.success("List deleted", `"${name}" has been deleted.`);
        setDeleteTarget(null);
        router.refresh();
      } else {
        toast.error("Failed to delete", res.error);
        setDeleteTarget(null);
      }
    });
  }

  const formOpen = createOpen || editTarget !== null;

  return (
    <>
      <PageHeader
        title="Lists"
        subtitle="Manage your subscriber lists and their members."
        actions={
          <Button variant="primary" onClick={openCreate}>
            New list
          </Button>
        }
      />

      {initialLists.length === 0 ? (
        <EmptyState
          icon="📋"
          title="No lists yet"
          description="Create your first list to start organizing subscribers."
          action={
            <Button variant="primary" onClick={openCreate}>
              New list
            </Button>
          }
        />
      ) : (
        <Table>
          <thead>
            <tr>
              <SortableTh
                active={sortKey === "name"}
                direction={sortDir}
                onSort={() => toggleSort("name")}
              >
                Name
              </SortableTh>
              <SortableTh
                active={sortKey === "type"}
                direction={sortDir}
                onSort={() => toggleSort("type")}
              >
                Type
              </SortableTh>
              <SortableTh
                active={sortKey === "total"}
                direction={sortDir}
                onSort={() => toggleSort("total")}
              >
                Members
              </SortableTh>
              <th>Tags</th>
              <SortableTh
                active={sortKey === "createdAt"}
                direction={sortDir}
                onSort={() => toggleSort("createdAt")}
              >
                Created
              </SortableTh>
              <th className="ui-td--actions">Actions</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((list) => (
              <tr key={list.id}>
                <td>
                  <Link
                    href={`/lists/${list.id}`}
                    style={{
                      color: "var(--color-link)",
                      textDecoration: "none",
                      fontWeight: 500,
                    }}
                  >
                    {list.name}
                  </Link>
                  {list.description && (
                    <div
                      style={{
                        fontSize: "var(--text-xs)",
                        color: "var(--color-text-muted)",
                        marginTop: 2,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        maxWidth: 260,
                      }}
                    >
                      {list.description}
                    </div>
                  )}
                </td>
                <td>
                  <Badge tone={list.type === "public" ? "info" : "neutral"} dot={false}>
                    {list.type === "public" ? "Public" : "Private"}
                  </Badge>
                </td>
                <td>
                  <span
                    style={{
                      display: "flex",
                      gap: "var(--space-1)",
                      alignItems: "center",
                      flexWrap: "wrap",
                    }}
                  >
                    {list.memberCounts.total === 0 ? (
                      <span style={{ color: "var(--color-text-muted)" }}>0</span>
                    ) : (
                      <>
                        {list.memberCounts.confirmed > 0 && (
                          <Badge tone="success" count dot={false}>
                            {list.memberCounts.confirmed.toLocaleString()}
                          </Badge>
                        )}
                        {list.memberCounts.unconfirmed > 0 && (
                          <Badge tone="warning" count dot={false}>
                            {list.memberCounts.unconfirmed.toLocaleString()}
                          </Badge>
                        )}
                        {list.memberCounts.unsubscribed > 0 && (
                          <Badge tone="neutral" count dot={false}>
                            {list.memberCounts.unsubscribed.toLocaleString()}
                          </Badge>
                        )}
                      </>
                    )}
                  </span>
                </td>
                <td>
                  {list.tags.length > 0 ? (
                    <span
                      style={{ display: "flex", gap: "var(--space-1)", flexWrap: "wrap" }}
                    >
                      {list.tags.slice(0, 3).map((tag) => (
                        <Badge key={tag} tone="neutral" dot={false}>
                          {tag}
                        </Badge>
                      ))}
                      {list.tags.length > 3 && (
                        <Badge tone="neutral" dot={false}>
                          +{list.tags.length - 3}
                        </Badge>
                      )}
                    </span>
                  ) : (
                    <span style={{ color: "var(--color-text-muted)" }}>—</span>
                  )}
                </td>
                <td style={{ color: "var(--color-text-secondary)", whiteSpace: "nowrap" }}>
                  {new Date(list.createdAt).toLocaleDateString()}
                </td>
                <td className="ui-td--actions">
                  <RowActions>
                    <IconButton
                      label="View list"
                      onClick={() => router.push(`/lists/${list.id}`)}
                    >
                      👁
                    </IconButton>
                    <IconButton label="Edit list" onClick={() => openEdit(list)}>
                      ✏️
                    </IconButton>
                    <IconButton
                      label="Delete list"
                      tone="danger"
                      onClick={() => setDeleteTarget(list)}
                    >
                      🗑️
                    </IconButton>
                  </RowActions>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}

      {/* Create / Edit modal */}
      <Modal
        open={formOpen}
        onClose={closeForm}
        title={editTarget ? "Edit list" : "New list"}
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={closeForm} disabled={isPending}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={editTarget ? handleEdit : handleCreate}
              disabled={isPending}
            >
              {isPending && <Spinner size="sm" inverse />}
              {editTarget ? "Save changes" : "Create list"}
            </Button>
          </>
        }
      >
        {formError && (
          <div
            style={{
              background: "var(--color-danger-bg)",
              color: "var(--color-danger-fg)",
              padding: "var(--space-3) var(--space-4)",
              borderRadius: "var(--radius-md)",
              fontSize: "var(--text-sm)",
              marginBottom: "var(--space-4)",
            }}
          >
            {formError}
          </div>
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
          <FormField label="Name" htmlFor="lf-name" required>
            <Input
              id="lf-name"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="e.g. Newsletter subscribers"
              invalid={formError !== null && !form.name.trim()}
              autoFocus
            />
          </FormField>
          <FormField label="Description" htmlFor="lf-desc">
            <Textarea
              id="lf-desc"
              rows={3}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Optional description"
            />
          </FormField>
          <FormField
            label="Type"
            htmlFor="lf-type"
            hint="Public lists can appear on a subscribe page."
          >
            <Select
              id="lf-type"
              value={form.type}
              onChange={(e) =>
                setForm((f) => ({ ...f, type: e.target.value as "public" | "private" }))
              }
            >
              <option value="private">Private</option>
              <option value="public">Public</option>
            </Select>
          </FormField>
          <FormField label="Tags" htmlFor="lf-tags" hint="Comma-separated tags.">
            <Input
              id="lf-tags"
              value={form.tags}
              onChange={(e) => setForm((f) => ({ ...f, tags: e.target.value }))}
              placeholder="e.g. newsletter, vip"
            />
          </FormField>
        </div>
      </Modal>

      {/* Delete confirmation modal */}
      <Modal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Delete list?"
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setDeleteTarget(null)}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button variant="danger" onClick={handleDelete} disabled={isPending}>
              {isPending && <Spinner size="sm" inverse />}
              Delete list
            </Button>
          </>
        }
      >
        <p style={{ color: "var(--color-text-primary)", fontSize: "var(--text-sm)", margin: 0 }}>
          This will permanently delete{" "}
          <strong>{deleteTarget?.name}</strong>
          {deleteTarget && deleteTarget.memberCounts.total > 0 && (
            <>
              {" "}and remove its{" "}
              <strong>{deleteTarget.memberCounts.total.toLocaleString()}</strong> member
              {deleteTarget.memberCounts.total !== 1 ? "s" : ""}
            </>
          )}
          . This cannot be undone.
        </p>
      </Modal>
    </>
  );
}
