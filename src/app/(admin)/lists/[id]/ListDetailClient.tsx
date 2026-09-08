"use client";

import {
  useState,
  useTransition,
  useCallback,
  useEffect,
  useRef,
} from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  PageHeader,
  Table,
  SortableTh,
  RowActions,
  IconButton,
  Badge,
  StatusPill,
  Modal,
  Button,
  FormField,
  Input,
  Textarea,
  Select,
  Card,
  Pagination,
  EmptyState,
  Spinner,
  useToast,
} from "@/components/ui";
import type { SortDirection } from "@/components/ui";
import {
  updateList,
  deleteList,
  getListMembers,
  addMember,
  removeMember,
  updateMemberStatus,
  searchContacts,
} from "../actions";
import type { ListRow, MemberRow, ContactRow } from "../types";

interface Props {
  list: ListRow;
  initialMembers: MemberRow[];
  initialTotal: number;
  pageSize: number;
}

type MemberSortKey = "email" | "status" | "subscribedAt";

// ── List settings form ─────────────────────────────────────────────────────

type ListForm = {
  name: string;
  description: string;
  type: "public" | "private";
  tags: string;
};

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

// ── Component ─────────────────────────────────────────────────────────────

export function ListDetailClient({ list: initialList, initialMembers, initialTotal, pageSize }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [isPending, startTransition] = useTransition();

  // List metadata state
  const [list, setList] = useState<ListRow>(initialList);

  // Members state
  const [members, setMembers] = useState<MemberRow[]>(initialMembers);
  const [total, setTotal] = useState(initialTotal);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [membersLoading, setMembersLoading] = useState(false);

  // Member sort
  const [sortKey, setSortKey] = useState<MemberSortKey>("subscribedAt");
  const [sortDir, setSortDir] = useState<SortDirection>("desc");

  // Modals
  const [editOpen, setEditOpen] = useState(false);
  const [deleteListOpen, setDeleteListOpen] = useState(false);
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<MemberRow | null>(null);
  const [statusTarget, setStatusTarget] = useState<MemberRow | null>(null);
  const [newStatus, setNewStatus] = useState<string>("");

  // List form
  const [listForm, setListForm] = useState<ListForm>(toForm(list));
  const [listFormError, setListFormError] = useState<string | null>(null);

  // Add member search
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<ContactRow[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pageCount = Math.max(1, Math.ceil(total / pageSize));

  // ── Fetch members ──────────────────────────────────────────────────────

  const fetchMembers = useCallback(
    async (p: number, sf: string) => {
      setMembersLoading(true);
      try {
        const res = await getListMembers(list.id, p, pageSize, sf || undefined);
        if (res.ok) {
          setMembers(res.data.items);
          setTotal(res.data.total);
        } else {
          toast.error("Failed to load members", res.error);
        }
      } finally {
        setMembersLoading(false);
      }
    },
    [list.id, pageSize, toast],
  );

  function handlePageChange(p: number) {
    setPage(p);
    fetchMembers(p, statusFilter);
  }

  function handleStatusFilter(sf: string) {
    setStatusFilter(sf);
    setPage(1);
    fetchMembers(1, sf);
  }

  function toggleMemberSort(key: MemberSortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  }

  // Client-side sort of current page
  const sortedMembers = [...members].sort((a, b) => {
    let cmp = 0;
    if (sortKey === "email") cmp = a.contact.email.localeCompare(b.contact.email);
    else if (sortKey === "status") cmp = a.status.localeCompare(b.status);
    else cmp = new Date(a.subscribedAt).getTime() - new Date(b.subscribedAt).getTime();
    return sortDir === "asc" ? cmp : -cmp;
  });

  // ── Edit list settings ────────────────────────────────────────────────

  function openEdit() {
    setListForm(toForm(list));
    setListFormError(null);
    setEditOpen(true);
  }

  function handleEditSubmit() {
    if (!listForm.name.trim()) {
      setListFormError("Name is required.");
      return;
    }
    setListFormError(null);
    startTransition(async () => {
      const res = await updateList(list.id, {
        name: listForm.name.trim(),
        description: listForm.description.trim() || null,
        type: listForm.type,
        tags: parseTags(listForm.tags),
      });
      if (res.ok) {
        setList((l) => ({
          ...l,
          name: listForm.name.trim(),
          description: listForm.description.trim() || null,
          type: listForm.type,
          tags: parseTags(listForm.tags),
        }));
        toast.success("List updated", "Settings saved.");
        setEditOpen(false);
        router.refresh();
      } else {
        setListFormError(res.error);
      }
    });
  }

  // ── Delete list ───────────────────────────────────────────────────────

  function handleDeleteList() {
    startTransition(async () => {
      const res = await deleteList(list.id);
      if (res.ok) {
        toast.success("List deleted", `"${list.name}" has been deleted.`);
        router.push("/lists");
      } else {
        toast.error("Failed to delete", res.error);
        setDeleteListOpen(false);
      }
    });
  }

  // ── Add member search ─────────────────────────────────────────────────

  function openAddMember() {
    setSearchQuery("");
    setSearchResults([]);
    setAddMemberOpen(true);
  }

  function handleSearchInput(q: string) {
    setSearchQuery(q);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    if (!q.trim()) {
      setSearchResults([]);
      return;
    }
    setSearchLoading(true);
    searchTimer.current = setTimeout(async () => {
      const res = await searchContacts(q, list.id);
      setSearchLoading(false);
      if (res.ok) setSearchResults(res.data.contacts);
    }, 350);
  }

  function handleAddContact(contact: ContactRow) {
    startTransition(async () => {
      const res = await addMember(list.id, contact.id);
      if (res.ok) {
        toast.success("Member added", `${contact.email} has been added to the list.`);
        setSearchResults((prev) => prev.filter((c) => c.id !== contact.id));
        setList((l) => ({
          ...l,
          memberCounts: { ...l.memberCounts, confirmed: l.memberCounts.confirmed + 1, total: l.memberCounts.total + 1 },
        }));
        fetchMembers(1, statusFilter);
        setPage(1);
      } else {
        toast.error("Failed to add member", res.error);
      }
    });
  }

  // ── Remove member ─────────────────────────────────────────────────────

  function handleRemoveMember() {
    if (!removeTarget) return;
    const email = removeTarget.contact.email;
    startTransition(async () => {
      const res = await removeMember(removeTarget.id, list.id);
      if (res.ok) {
        toast.success("Member removed", `${email} has been removed.`);
        setRemoveTarget(null);
        setList((l) => ({
          ...l,
          memberCounts: {
            ...l.memberCounts,
            [removeTarget.status]: Math.max(0, (l.memberCounts as Record<string, number>)[removeTarget.status] - 1),
            total: Math.max(0, l.memberCounts.total - 1),
          },
        }));
        fetchMembers(page, statusFilter);
      } else {
        toast.error("Failed to remove", res.error);
        setRemoveTarget(null);
      }
    });
  }

  // ── Update member status ──────────────────────────────────────────────

  function openStatusChange(member: MemberRow) {
    setStatusTarget(member);
    setNewStatus(member.status);
  }

  function handleStatusChange() {
    if (!statusTarget) return;
    if (newStatus === statusTarget.status) {
      setStatusTarget(null);
      return;
    }
    startTransition(async () => {
      const res = await updateMemberStatus(statusTarget.id, newStatus, list.id);
      if (res.ok) {
        toast.success("Status updated");
        setStatusTarget(null);
        fetchMembers(page, statusFilter);
      } else {
        toast.error("Failed to update status", res.error);
        setStatusTarget(null);
      }
    });
  }

  // ── Render ────────────────────────────────────────────────────────────

  return (
    <>
      <PageHeader
        title={list.name}
        subtitle={list.description ?? undefined}
        actions={
          <span style={{ display: "flex", gap: "var(--space-2)" }}>
            <Button variant="secondary" onClick={() => router.push("/lists")}>
              ← Lists
            </Button>
            <Button variant="secondary" onClick={openEdit}>
              Edit settings
            </Button>
            <Button variant="danger" onClick={() => setDeleteListOpen(true)}>
              Delete
            </Button>
          </span>
        }
      />

      {/* Stats row */}
      <div
        style={{
          display: "flex",
          gap: "var(--space-3)",
          marginBottom: "var(--space-6)",
          flexWrap: "wrap",
        }}
      >
        <StatChip label="Confirmed" value={list.memberCounts.confirmed} tone="success" />
        <StatChip label="Unconfirmed" value={list.memberCounts.unconfirmed} tone="warning" />
        <StatChip label="Unsubscribed" value={list.memberCounts.unsubscribed} tone="neutral" />
        <StatChip label="Total" value={list.memberCounts.total} tone="info" />
      </div>

      {/* List settings summary */}
      <Card
        title="Settings"
        actions={
          <Button size="sm" variant="secondary" onClick={openEdit}>
            Edit
          </Button>
        }
      >
        <dl
          style={{
            display: "grid",
            gridTemplateColumns: "auto 1fr",
            gap: "var(--space-2) var(--space-6)",
            fontSize: "var(--text-sm)",
            margin: 0,
          }}
        >
          <Def label="Type">
            <Badge tone={list.type === "public" ? "info" : "neutral"} dot={false}>
              {list.type === "public" ? "Public" : "Private"}
            </Badge>
          </Def>
          <Def label="Opt-in">
            <Badge tone="neutral" dot={false}>
              {list.optIn === "double" ? "Double" : "Single"}
            </Badge>
          </Def>
          <Def label="Tags">
            {list.tags.length > 0 ? (
              <span style={{ display: "flex", gap: "var(--space-1)", flexWrap: "wrap" }}>
                {list.tags.map((t) => (
                  <Badge key={t} tone="neutral" dot={false}>
                    {t}
                  </Badge>
                ))}
              </span>
            ) : (
              <span style={{ color: "var(--color-text-muted)" }}>—</span>
            )}
          </Def>
        </dl>
      </Card>

      {/* Members section */}
      <div style={{ marginTop: "var(--space-8)" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: "var(--space-4)",
            gap: "var(--space-3)",
            flexWrap: "wrap",
          }}
        >
          <h2
            style={{
              fontSize: "var(--text-md)",
              fontWeight: 600,
              margin: 0,
              color: "var(--color-text-primary)",
            }}
          >
            Members
            {total > 0 && (
              <span
                style={{
                  marginLeft: "var(--space-2)",
                  fontSize: "var(--text-sm)",
                  color: "var(--color-text-muted)",
                  fontWeight: 400,
                }}
              >
                ({total.toLocaleString()})
              </span>
            )}
          </h2>
          <div style={{ display: "flex", gap: "var(--space-2)", alignItems: "center" }}>
            <Select
              value={statusFilter}
              onChange={(e) => handleStatusFilter(e.target.value)}
              style={{ minWidth: 140 }}
            >
              <option value="">All statuses</option>
              <option value="confirmed">Confirmed</option>
              <option value="unconfirmed">Unconfirmed</option>
              <option value="unsubscribed">Unsubscribed</option>
            </Select>
            <Button variant="primary" onClick={openAddMember}>
              Add member
            </Button>
          </div>
        </div>

        {membersLoading ? (
          <div style={{ padding: "var(--space-10)", display: "flex", justifyContent: "center" }}>
            <Spinner size="md" />
          </div>
        ) : members.length === 0 ? (
          <EmptyState
            icon="👥"
            title="No members yet"
            description={
              statusFilter
                ? `No members with status "${statusFilter}".`
                : "Add contacts to this list to get started."
            }
            action={
              !statusFilter ? (
                <Button variant="primary" onClick={openAddMember}>
                  Add member
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <SortableTh
                    active={sortKey === "email"}
                    direction={sortDir}
                    onSort={() => toggleMemberSort("email")}
                  >
                    Contact
                  </SortableTh>
                  <th>Contact status</th>
                  <SortableTh
                    active={sortKey === "status"}
                    direction={sortDir}
                    onSort={() => toggleMemberSort("status")}
                  >
                    Member status
                  </SortableTh>
                  <SortableTh
                    active={sortKey === "subscribedAt"}
                    direction={sortDir}
                    onSort={() => toggleMemberSort("subscribedAt")}
                  >
                    Subscribed
                  </SortableTh>
                  <th className="ui-td--actions">Actions</th>
                </tr>
              </thead>
              <tbody>
                {sortedMembers.map((member) => (
                  <tr key={member.id}>
                    <td>
                      <div style={{ fontWeight: 500 }}>
                        <Link
                          href={`/contacts/${member.contact.id}`}
                          style={{ color: "var(--color-link)", textDecoration: "none" }}
                        >
                          {member.contact.email}
                        </Link>
                      </div>
                      {member.contact.name && (
                        <div
                          style={{
                            fontSize: "var(--text-xs)",
                            color: "var(--color-text-muted)",
                            marginTop: 1,
                          }}
                        >
                          {member.contact.name}
                        </div>
                      )}
                    </td>
                    <td>
                      <StatusPill status={member.contact.status as never} dotless />
                    </td>
                    <td>
                      <StatusPill status={member.status as never} />
                    </td>
                    <td
                      style={{
                        color: "var(--color-text-secondary)",
                        whiteSpace: "nowrap",
                        fontSize: "var(--text-sm)",
                      }}
                    >
                      {new Date(member.subscribedAt).toLocaleDateString()}
                    </td>
                    <td className="ui-td--actions">
                      <RowActions>
                        <IconButton
                          label="Change status"
                          onClick={() => openStatusChange(member)}
                        >
                          🔄
                        </IconButton>
                        <IconButton
                          label="Remove member"
                          tone="danger"
                          onClick={() => setRemoveTarget(member)}
                        >
                          🗑️
                        </IconButton>
                      </RowActions>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>

            {pageCount > 1 && (
              <div style={{ marginTop: "var(--space-4)" }}>
                <Pagination
                  page={page}
                  pageCount={pageCount}
                  onPageChange={handlePageChange}
                  info={`${((page - 1) * pageSize + 1).toLocaleString()}–${Math.min(page * pageSize, total).toLocaleString()} of ${total.toLocaleString()}`}
                />
              </div>
            )}
          </>
        )}
      </div>

      {/* Edit settings modal */}
      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit list settings"
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditOpen(false)} disabled={isPending}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleEditSubmit} disabled={isPending}>
              {isPending && <Spinner size="sm" inverse />}
              Save changes
            </Button>
          </>
        }
      >
        {listFormError && (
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
            {listFormError}
          </div>
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
          <FormField label="Name" htmlFor="ldf-name" required>
            <Input
              id="ldf-name"
              value={listForm.name}
              onChange={(e) => setListForm((f) => ({ ...f, name: e.target.value }))}
              invalid={listFormError !== null && !listForm.name.trim()}
              autoFocus
            />
          </FormField>
          <FormField label="Description" htmlFor="ldf-desc">
            <Textarea
              id="ldf-desc"
              rows={3}
              value={listForm.description}
              onChange={(e) => setListForm((f) => ({ ...f, description: e.target.value }))}
            />
          </FormField>
          <FormField label="Type" htmlFor="ldf-type">
            <Select
              id="ldf-type"
              value={listForm.type}
              onChange={(e) =>
                setListForm((f) => ({ ...f, type: e.target.value as "public" | "private" }))
              }
            >
              <option value="private">Private</option>
              <option value="public">Public</option>
            </Select>
          </FormField>
          <FormField label="Tags" htmlFor="ldf-tags" hint="Comma-separated tags.">
            <Input
              id="ldf-tags"
              value={listForm.tags}
              onChange={(e) => setListForm((f) => ({ ...f, tags: e.target.value }))}
              placeholder="e.g. newsletter, vip"
            />
          </FormField>
        </div>
      </Modal>

      {/* Delete list modal */}
      <Modal
        open={deleteListOpen}
        onClose={() => setDeleteListOpen(false)}
        title="Delete list?"
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setDeleteListOpen(false)}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button variant="danger" onClick={handleDeleteList} disabled={isPending}>
              {isPending && <Spinner size="sm" inverse />}
              Delete list
            </Button>
          </>
        }
      >
        <p style={{ color: "var(--color-text-primary)", fontSize: "var(--text-sm)", margin: 0 }}>
          This will permanently delete <strong>{list.name}</strong>
          {list.memberCounts.total > 0 && (
            <>
              {" "}and remove its{" "}
              <strong>{list.memberCounts.total.toLocaleString()}</strong> member
              {list.memberCounts.total !== 1 ? "s" : ""}
            </>
          )}
          . This cannot be undone.
        </p>
      </Modal>

      {/* Add member modal */}
      <Modal
        open={addMemberOpen}
        onClose={() => setAddMemberOpen(false)}
        title="Add member"
        size="md"
        footer={
          <Button variant="secondary" onClick={() => setAddMemberOpen(false)}>
            Close
          </Button>
        }
      >
        <FormField label="Search contacts" htmlFor="add-member-q">
          <Input
            id="add-member-q"
            value={searchQuery}
            onChange={(e) => handleSearchInput(e.target.value)}
            placeholder="Email or name…"
            autoFocus
          />
        </FormField>

        <div style={{ marginTop: "var(--space-3)", minHeight: 120 }}>
          {searchLoading && (
            <div style={{ display: "flex", justifyContent: "center", padding: "var(--space-4)" }}>
              <Spinner size="sm" />
            </div>
          )}
          {!searchLoading && searchQuery && searchResults.length === 0 && (
            <p
              style={{
                color: "var(--color-text-muted)",
                fontSize: "var(--text-sm)",
                textAlign: "center",
                padding: "var(--space-4)",
              }}
            >
              No contacts found — all matching contacts may already be members.
            </p>
          )}
          {!searchLoading && searchResults.length > 0 && (
            <div
              style={{
                border: "1px solid var(--color-border)",
                borderRadius: "var(--radius-md)",
                overflow: "hidden",
              }}
            >
              {searchResults.map((contact, idx) => (
                <div
                  key={contact.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "var(--space-3) var(--space-4)",
                    borderTop: idx > 0 ? "1px solid var(--color-border)" : "none",
                    background: "var(--color-surface)",
                  }}
                >
                  <div>
                    <div style={{ fontSize: "var(--text-sm)", fontWeight: 500 }}>
                      {contact.email}
                    </div>
                    {contact.name && (
                      <div style={{ fontSize: "var(--text-xs)", color: "var(--color-text-muted)" }}>
                        {contact.name}
                      </div>
                    )}
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)" }}>
                    <StatusPill status={contact.status as never} dotless />
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={isPending}
                      onClick={() => handleAddContact(contact)}
                    >
                      Add
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>

      {/* Remove member modal */}
      <Modal
        open={removeTarget !== null}
        onClose={() => setRemoveTarget(null)}
        title="Remove member?"
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setRemoveTarget(null)}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button variant="danger" onClick={handleRemoveMember} disabled={isPending}>
              {isPending && <Spinner size="sm" inverse />}
              Remove
            </Button>
          </>
        }
      >
        <p style={{ color: "var(--color-text-primary)", fontSize: "var(--text-sm)", margin: 0 }}>
          Remove <strong>{removeTarget?.contact.email}</strong> from this list? Their contact record
          will remain, but they will no longer be a member.
        </p>
      </Modal>

      {/* Change status modal */}
      <Modal
        open={statusTarget !== null}
        onClose={() => setStatusTarget(null)}
        title="Change member status"
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setStatusTarget(null)}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button variant="primary" onClick={handleStatusChange} disabled={isPending}>
              {isPending && <Spinner size="sm" inverse />}
              Save
            </Button>
          </>
        }
      >
        <p
          style={{
            color: "var(--color-text-secondary)",
            fontSize: "var(--text-sm)",
            marginTop: 0,
            marginBottom: "var(--space-4)",
          }}
        >
          {statusTarget?.contact.email}
        </p>
        <FormField label="Status" htmlFor="ms-status">
          <Select
            id="ms-status"
            value={newStatus}
            onChange={(e) => setNewStatus(e.target.value)}
          >
            <option value="confirmed">Confirmed</option>
            <option value="unconfirmed">Unconfirmed</option>
            <option value="unsubscribed">Unsubscribed</option>
          </Select>
        </FormField>
      </Modal>
    </>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────

function StatChip({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "success" | "warning" | "neutral" | "info";
}) {
  return (
    <div
      style={{
        background: "var(--color-surface)",
        border: "1px solid var(--color-border)",
        borderRadius: "var(--radius-lg)",
        padding: "var(--space-4) var(--space-5)",
        minWidth: 100,
      }}
    >
      <div
        style={{
          fontSize: "var(--text-xs)",
          fontWeight: 600,
          textTransform: "uppercase",
          letterSpacing: "0.06em",
          color: "var(--color-text-secondary)",
          marginBottom: "var(--space-1)",
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontSize: "var(--text-xl)",
          fontWeight: 700,
          color: "var(--color-text-primary)",
        }}
      >
        {value.toLocaleString()}
      </div>
    </div>
  );
}

function Def({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt
        style={{
          color: "var(--color-text-secondary)",
          fontWeight: 500,
          alignSelf: "center",
        }}
      >
        {label}
      </dt>
      <dd style={{ margin: 0, alignSelf: "center" }}>{children}</dd>
    </>
  );
}
