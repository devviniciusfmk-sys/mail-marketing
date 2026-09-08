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
  EmptyState,
  Spinner,
  useToast,
} from "@/components/ui";
import type { SortDirection } from "@/components/ui";
import { deleteTemplate, setDefaultTemplate } from "./actions";
import type { TemplateRow } from "./types";

type SortKey = "name" | "type" | "updatedAt";

export function TemplatesClient({ initialTemplates }: { initialTemplates: TemplateRow[] }) {
  const router = useRouter();
  const toast = useToast();
  const [isPending, startTransition] = useTransition();

  const [sortKey, setSortKey] = useState<SortKey>("updatedAt");
  const [sortDir, setSortDir] = useState<SortDirection>("desc");
  const [deleteTarget, setDeleteTarget] = useState<TemplateRow | null>(null);

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  }

  const sorted = useMemo(() => {
    return [...initialTemplates].sort((a, b) => {
      let cmp = 0;
      if (sortKey === "name") cmp = a.name.localeCompare(b.name);
      else if (sortKey === "type") cmp = a.type.localeCompare(b.type);
      else cmp = new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime();
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [initialTemplates, sortKey, sortDir]);

  function handleSetDefault(t: TemplateRow) {
    if (t.isDefault) return;
    startTransition(async () => {
      const res = await setDefaultTemplate(t.id);
      if (res.ok) {
        toast.success("Default template set", `"${t.name}" is now the default.`);
        router.refresh();
      } else {
        toast.error("Failed to set default", res.error);
      }
    });
  }

  function handleDelete() {
    if (!deleteTarget) return;
    const name = deleteTarget.name;
    startTransition(async () => {
      const res = await deleteTemplate(deleteTarget.id);
      if (res.ok) {
        toast.success("Template deleted", `"${name}" has been deleted.`);
        setDeleteTarget(null);
        router.refresh();
      } else {
        toast.error("Failed to delete", res.error);
        setDeleteTarget(null);
      }
    });
  }

  return (
    <>
      <PageHeader
        title="Templates"
        subtitle="Reusable HTML wrappers with merge placeholders and a content slot."
        actions={
          <Link href="/templates/new" className="ui-btn ui-btn--primary">
            New template
          </Link>
        }
      />

      {initialTemplates.length === 0 ? (
        <EmptyState
          icon="📄"
          title="No templates yet"
          description="Create your first template to reuse a consistent HTML wrapper across campaigns."
          action={
            <Link href="/templates/new" className="ui-btn ui-btn--primary">
              New template
            </Link>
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
              <th>Subject</th>
              <th>Default</th>
              <SortableTh
                active={sortKey === "updatedAt"}
                direction={sortDir}
                onSort={() => toggleSort("updatedAt")}
              >
                Updated
              </SortableTh>
              <th className="ui-td--actions">Actions</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((t) => (
              <tr key={t.id}>
                <td>
                  <Link
                    href={`/templates/${t.id}/edit`}
                    style={{
                      color: "var(--color-link)",
                      textDecoration: "none",
                      fontWeight: 500,
                    }}
                  >
                    {t.name}
                  </Link>
                </td>
                <td>
                  <Badge tone={t.type === "transactional" ? "info" : "neutral"} dot={false}>
                    {t.type === "transactional" ? "Transactional" : "Campaign"}
                  </Badge>
                </td>
                <td style={{ color: "var(--color-text-secondary)" }}>
                  {t.subject ? (
                    <span
                      style={{
                        display: "inline-block",
                        maxWidth: 280,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        verticalAlign: "bottom",
                      }}
                    >
                      {t.subject}
                    </span>
                  ) : (
                    <span style={{ color: "var(--color-text-muted)" }}>—</span>
                  )}
                </td>
                <td>
                  {t.isDefault ? (
                    <Badge tone="brand" dot={false}>
                      Default
                    </Badge>
                  ) : (
                    <span style={{ color: "var(--color-text-muted)" }}>—</span>
                  )}
                </td>
                <td style={{ color: "var(--color-text-secondary)", whiteSpace: "nowrap" }}>
                  {new Date(t.updatedAt).toLocaleDateString()}
                </td>
                <td className="ui-td--actions">
                  <RowActions>
                    <IconButton
                      label="Edit template"
                      onClick={() => router.push(`/templates/${t.id}/edit`)}
                    >
                      ✏️
                    </IconButton>
                    <IconButton
                      label={t.isDefault ? "Already the default" : "Set as default"}
                      onClick={() => handleSetDefault(t)}
                      disabled={t.isDefault || isPending}
                    >
                      ⭐
                    </IconButton>
                    <IconButton
                      label="Delete template"
                      tone="danger"
                      onClick={() => setDeleteTarget(t)}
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

      {/* Delete confirmation modal */}
      <Modal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Delete template?"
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
              Delete template
            </Button>
          </>
        }
      >
        <p style={{ color: "var(--color-text-primary)", fontSize: "var(--text-sm)", margin: 0 }}>
          This will permanently delete <strong>{deleteTarget?.name}</strong>. Campaigns already sent
          are unaffected, but any draft using it will fall back to a raw body. This cannot be undone.
        </p>
      </Modal>
    </>
  );
}
