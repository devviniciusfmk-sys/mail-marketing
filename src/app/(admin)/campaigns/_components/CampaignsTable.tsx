"use client";

// Campaigns index table (SCREEN 10). Receives already-serialized rows from the
// server page and owns client interactivity: row navigation, delete confirmation
// (Modal, never window.confirm), and sorting by name/created.
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Table,
  SortableTh,
  RowActions,
  IconButton,
  StatusPill,
  Button,
  Modal,
  useToast,
  type SortDirection,
} from "@/components/ui";
import { apiDelete } from "./api";
import { formatDate, formatNumber } from "./format";
import { hasReport, isEditable } from "./status";
import type { CampaignRow } from "./types";

type SortKey = "name" | "createdAt";

export function CampaignsTable({ campaigns }: { campaigns: CampaignRow[] }) {
  const router = useRouter();
  const toast = useToast();
  const [sortKey, setSortKey] = useState<SortKey>("createdAt");
  const [direction, setDirection] = useState<SortDirection>("desc");
  const [pendingDelete, setPendingDelete] = useState<CampaignRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const sorted = useMemo(() => {
    const rows = [...campaigns];
    rows.sort((a, b) => {
      let cmp = 0;
      if (sortKey === "name") cmp = a.name.localeCompare(b.name);
      else cmp = a.createdAt.localeCompare(b.createdAt);
      return direction === "asc" ? cmp : -cmp;
    });
    return rows;
  }, [campaigns, sortKey, direction]);

  function toggleSort(key: SortKey) {
    if (key === sortKey) setDirection((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setDirection(key === "name" ? "asc" : "desc");
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    const res = await apiDelete(`/api/campaigns/${pendingDelete.id}`);
    setDeleting(false);
    if (res.ok) {
      toast.success("Campaign deleted", `"${pendingDelete.name}" was removed.`);
      setPendingDelete(null);
      router.refresh();
    } else {
      toast.error("Couldn't delete campaign", res.error);
    }
  }

  return (
    <>
      <Table>
        <thead>
          <tr>
            <SortableTh
              active={sortKey === "name"}
              direction={sortKey === "name" ? direction : undefined}
              onSort={() => toggleSort("name")}
            >
              Campaign
            </SortableTh>
            <th>Status</th>
            <th>Template</th>
            <th className="ui-table__num">Lists</th>
            <th className="ui-table__num">Recipients</th>
            <th className="ui-table__num">Sent</th>
            <SortableTh
              active={sortKey === "createdAt"}
              direction={sortKey === "createdAt" ? direction : undefined}
              onSort={() => toggleSort("createdAt")}
            >
              Created
            </SortableTh>
            <th className="ui-td--actions">Actions</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((c) => {
            const target = hasReport(c.status)
              ? `/campaigns/${c.id}/report`
              : isEditable(c.status)
                ? `/campaigns/${c.id}/edit`
                : `/campaigns/${c.id}/send`;
            return (
              <tr key={c.id}>
                <td>
                  <Link href={target} style={{ fontWeight: 500, color: "var(--color-link)" }}>
                    {c.name}
                  </Link>
                  <div style={{ color: "var(--color-text-secondary)", fontSize: "var(--text-xs)" }}>
                    {c.subject}
                  </div>
                </td>
                <td>
                  <StatusPill status={c.status} />
                </td>
                <td style={{ color: c.templateName ? undefined : "var(--color-text-muted)" }}>
                  {c.templateName ?? "No template"}
                </td>
                <td className="ui-table__num">{formatNumber(c.listCount)}</td>
                <td className="ui-table__num">{formatNumber(c.sendCount)}</td>
                <td className="ui-table__num">{formatNumber(c.sentCount)}</td>
                <td>{formatDate(c.createdAt)}</td>
                <td className="ui-td--actions">
                  <RowActions>
                    {isEditable(c.status) && (
                      <IconButton label="Edit campaign" onClick={() => router.push(`/campaigns/${c.id}/edit`)}>
                        ✏️
                      </IconButton>
                    )}
                    <IconButton
                      label="Schedule or send"
                      onClick={() => router.push(`/campaigns/${c.id}/send`)}
                    >
                      📤
                    </IconButton>
                    {hasReport(c.status) && (
                      <IconButton
                        label="View report"
                        onClick={() => router.push(`/campaigns/${c.id}/report`)}
                      >
                        📊
                      </IconButton>
                    )}
                    <IconButton label="Delete campaign" tone="danger" onClick={() => setPendingDelete(c)}>
                      🗑️
                    </IconButton>
                  </RowActions>
                </td>
              </tr>
            );
          })}
        </tbody>
      </Table>

      <Modal
        open={pendingDelete !== null}
        onClose={() => (deleting ? undefined : setPendingDelete(null))}
        title="Delete campaign?"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPendingDelete(null)} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="danger" onClick={confirmDelete} disabled={deleting}>
              {deleting ? "Deleting…" : "Delete"}
            </Button>
          </>
        }
      >
        This permanently deletes <strong>{pendingDelete?.name}</strong> and all of its
        send records and tracking events. This cannot be undone.
      </Modal>
    </>
  );
}
