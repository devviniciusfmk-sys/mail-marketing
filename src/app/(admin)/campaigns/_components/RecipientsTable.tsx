"use client";

// Report screen (13) — per-recipient activity. Fetches /api/campaigns/[id]/sends
// with a status filter + pagination. Receives the first page from the server for an
// instant first paint, then re-fetches on filter/page change.
import { useEffect, useRef, useState } from "react";
import {
  Table,
  StatusPill,
  Pagination,
  Tabs,
  Spinner,
  EmptyState,
} from "@/components/ui";
import { CAMPAIGN_SEND_STATUS, type CampaignSendStatus } from "@/lib/enums";
import { apiFetch } from "./api";
import { formatDateTime } from "./format";
import type { RecipientRow } from "./types";

type SendsResponse = { items: ApiSend[]; total: number; page: number; pageSize: number };
type ApiSend = {
  id: string;
  status: CampaignSendStatus;
  attempts: number;
  lastError: string | null;
  skippedReason: string | null;
  sentAt: string | null;
  contact: { id: string; email: string; name: string | null } | null;
  email: string;
};

const PAGE_SIZE = 25;
const FILTERS = [
  { id: "all", label: "All" },
  ...CAMPAIGN_SEND_STATUS.map((s) => ({ id: s, label: s[0].toUpperCase() + s.slice(1) })),
];

function mapRow(s: ApiSend): RecipientRow {
  return {
    id: s.id,
    email: s.contact?.email ?? s.email,
    name: s.contact?.name ?? null,
    status: s.status,
    attempts: s.attempts,
    lastError: s.lastError,
    skippedReason: s.skippedReason,
    sentAt: s.sentAt,
  };
}

export function RecipientsTable({
  campaignId,
  initial,
  initialTotal,
}: {
  campaignId: string;
  initial: RecipientRow[];
  initialTotal: number;
}) {
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<RecipientRow[]>(initial);
  const [total, setTotal] = useState(initialTotal);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Skip the first fetch — the server already gave us page 1 of "all".
  const firstRun = useRef(true);

  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    const qs = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
    if (filter !== "all") qs.set("status", filter);
    apiFetch<SendsResponse>(`/api/campaigns/${campaignId}/sends?${qs.toString()}`).then((res) => {
      if (cancelled) return;
      setLoading(false);
      if (res.ok) {
        setRows(res.data.items.map(mapRow));
        setTotal(res.data.total);
      } else setError(res.error);
    });
    return () => {
      cancelled = true;
    };
  }, [campaignId, filter, page]);

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
      <Tabs
        value={filter}
        onChange={(id) => {
          setFilter(id);
          setPage(1);
        }}
        items={FILTERS}
      />

      {error ? (
        <EmptyState icon="⚠️" title="Couldn't load recipients" description={error} />
      ) : rows.length === 0 && !loading ? (
        <EmptyState
          icon="📭"
          title="No recipients here yet"
          description={
            filter === "all"
              ? "Recipients appear once this campaign is sent."
              : `No recipients with status "${filter}".`
          }
        />
      ) : (
        <>
          <div style={{ position: "relative" }}>
            {loading && (
              <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(250,250,248,0.6)", zIndex: 1 }}>
                <Spinner size="md" label="Loading recipients" />
              </div>
            )}
            <Table>
              <thead>
                <tr>
                  <th>Recipient</th>
                  <th>Status</th>
                  <th className="ui-table__num">Attempts</th>
                  <th>Sent at</th>
                  <th>Detail</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <div style={{ fontWeight: 500 }}>{r.email}</div>
                      {r.name && (
                        <div style={{ color: "var(--color-text-secondary)", fontSize: "var(--text-xs)" }}>
                          {r.name}
                        </div>
                      )}
                    </td>
                    <td><StatusPill status={r.status} /></td>
                    <td className="ui-table__num">{r.attempts}</td>
                    <td>{formatDateTime(r.sentAt) || "—"}</td>
                    <td style={{ color: "var(--color-text-secondary)", fontSize: "var(--text-xs)" }}>
                      {r.status === "skipped"
                        ? r.skippedReason ?? "skipped"
                        : r.lastError ?? ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
          <Pagination
            page={page}
            pageCount={pageCount}
            onPageChange={setPage}
            info={`${from}–${to} of ${total.toLocaleString("en-US")}`}
          />
        </>
      )}
    </div>
  );
}
