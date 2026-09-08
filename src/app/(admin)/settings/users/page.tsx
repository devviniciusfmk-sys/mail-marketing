"use client";
import { useState, useEffect, useCallback } from "react";
import {
  PageHeader,
  Card,
  Table,
  RowActions,
  IconButton,
  Button,
  Modal,
  FormField,
  Input,
  Toggle,
  EmptyState,
  Spinner,
  Badge,
  useToast,
} from "@/components/ui";

type UserRow = {
  id: string;
  email: string;
  name: string | null;
  role: string;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
};

type ModalMode = "create" | "edit" | "password" | "delete" | null;

type CreateForm = { email: string; name: string; password: string; isActive: boolean };
type EditForm = { email: string; name: string; isActive: boolean };
type PwForm = { password: string; confirm: string };

const emptyCreate: CreateForm = { email: "", name: "", password: "", isActive: true };
const emptyPw: PwForm = { password: "", confirm: "" };

function formatDate(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString(undefined, { dateStyle: "medium" });
}

export default function SettingsUsersPage() {
  const toast = useToast();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<ModalMode>(null);
  const [selected, setSelected] = useState<UserRow | null>(null);

  // Create form
  const [createForm, setCreateForm] = useState<CreateForm>(emptyCreate);
  const [createErrors, setCreateErrors] = useState<Partial<CreateForm>>({});
  const [createBusy, setCreateBusy] = useState(false);

  // Edit form
  const [editForm, setEditForm] = useState<EditForm>({ email: "", name: "", isActive: true });
  const [editErrors, setEditErrors] = useState<Partial<EditForm>>({});
  const [editBusy, setEditBusy] = useState(false);

  // Password form
  const [pwForm, setPwForm] = useState<PwForm>(emptyPw);
  const [pwErrors, setPwErrors] = useState<Partial<PwForm>>({});
  const [pwBusy, setPwBusy] = useState(false);

  // Delete
  const [deleteBusy, setDeleteBusy] = useState(false);

  const loadUsers = useCallback(async () => {
    try {
      const res = await fetch("/api/users");
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Failed to load");
      setUsers(json.data.items ?? []);
    } catch {
      toast.error("Could not load users.");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const closeModal = () => {
    setModal(null);
    setSelected(null);
    setCreateForm(emptyCreate);
    setCreateErrors({});
    setEditErrors({});
    setPwForm(emptyPw);
    setPwErrors({});
  };

  const openCreate = () => {
    setCreateForm(emptyCreate);
    setCreateErrors({});
    setModal("create");
  };

  const openEdit = (u: UserRow) => {
    setSelected(u);
    setEditForm({ email: u.email, name: u.name ?? "", isActive: u.isActive });
    setEditErrors({});
    setModal("edit");
  };

  const openPassword = (u: UserRow) => {
    setSelected(u);
    setPwForm(emptyPw);
    setPwErrors({});
    setModal("password");
  };

  const openDelete = (u: UserRow) => {
    setSelected(u);
    setModal("delete");
  };

  /* ── Create ─────────────────────────────────────── */
  const validateCreate = (): Partial<CreateForm> => {
    const e: Partial<CreateForm> = {};
    if (!createForm.email.trim()) e.email = "Email is required.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(createForm.email)) e.email = "Enter a valid email.";
    if (createForm.password.length < 8) e.password = "Password must be at least 8 characters.";
    return e;
  };

  const handleCreate = async () => {
    const errs = validateCreate();
    if (Object.keys(errs).length) { setCreateErrors(errs); return; }
    setCreateBusy(true);
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: createForm.email.trim(),
          name: createForm.name.trim() || null,
          password: createForm.password,
          isActive: createForm.isActive,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Create failed");
      toast.success("User created.", createForm.email);
      closeModal();
      await loadUsers();
    } catch (err) {
      toast.error("Create failed", err instanceof Error ? err.message : "Please try again.");
    } finally {
      setCreateBusy(false);
    }
  };

  /* ── Edit ───────────────────────────────────────── */
  const validateEdit = (): Partial<EditForm> => {
    const e: Partial<EditForm> = {};
    if (!editForm.email.trim()) e.email = "Email is required.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editForm.email)) e.email = "Enter a valid email.";
    return e;
  };

  const handleEdit = async () => {
    if (!selected) return;
    const errs = validateEdit();
    if (Object.keys(errs).length) { setEditErrors(errs); return; }
    setEditBusy(true);
    try {
      const res = await fetch(`/api/users/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: editForm.email.trim(),
          name: editForm.name.trim() || null,
          isActive: editForm.isActive,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Update failed");
      toast.success("User updated.");
      closeModal();
      await loadUsers();
    } catch (err) {
      toast.error("Update failed", err instanceof Error ? err.message : "Please try again.");
    } finally {
      setEditBusy(false);
    }
  };

  /* ── Password ───────────────────────────────────── */
  const validatePw = (): Partial<PwForm> => {
    const e: Partial<PwForm> = {};
    if (pwForm.password.length < 8) e.password = "Password must be at least 8 characters.";
    if (pwForm.password !== pwForm.confirm) e.confirm = "Passwords do not match.";
    return e;
  };

  const handlePassword = async () => {
    if (!selected) return;
    const errs = validatePw();
    if (Object.keys(errs).length) { setPwErrors(errs); return; }
    setPwBusy(true);
    try {
      const res = await fetch(`/api/users/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: pwForm.password }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Update failed");
      toast.success("Password changed.");
      closeModal();
    } catch (err) {
      toast.error("Password change failed", err instanceof Error ? err.message : "Please try again.");
    } finally {
      setPwBusy(false);
    }
  };

  /* ── Delete ─────────────────────────────────────── */
  const handleDelete = async () => {
    if (!selected) return;
    setDeleteBusy(true);
    try {
      const res = await fetch(`/api/users/${selected.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Delete failed");
      toast.success("User removed.", selected.email);
      closeModal();
      await loadUsers();
    } catch (err) {
      toast.error("Delete failed", err instanceof Error ? err.message : "Cannot delete the last admin.");
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Users"
        subtitle="Manage admin accounts for this instance."
        actions={
          <Button variant="primary" onClick={openCreate}>
            Add user
          </Button>
        }
      />

      <Card>
        {loading ? (
          <div style={{ display: "flex", justifyContent: "center", padding: "var(--space-10)" }}>
            <Spinner size="lg" label="Loading users…" />
          </div>
        ) : users.length === 0 ? (
          <EmptyState
            icon="👤"
            title="No users yet"
            description="Add an admin account to get started."
            action={
              <Button variant="primary" onClick={openCreate}>
                Add user
              </Button>
            }
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Status</th>
                <th>Last login</th>
                <th>Created</th>
                <th className="ui-td--actions">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td>{u.name ?? <span style={{ color: "var(--color-text-muted)" }}>—</span>}</td>
                  <td>{u.email}</td>
                  <td>
                    <Badge tone="neutral">{u.role}</Badge>
                  </td>
                  <td>
                    <Badge tone={u.isActive ? "success" : "neutral"}>
                      {u.isActive ? "Active" : "Inactive"}
                    </Badge>
                  </td>
                  <td>{formatDate(u.lastLoginAt)}</td>
                  <td>{formatDate(u.createdAt)}</td>
                  <td className="ui-td--actions">
                    <RowActions>
                      <IconButton label="Edit user" onClick={() => openEdit(u)}>
                        ✏️
                      </IconButton>
                      <IconButton label="Change password" onClick={() => openPassword(u)}>
                        🔑
                      </IconButton>
                      <IconButton
                        label="Delete user"
                        tone="danger"
                        onClick={() => openDelete(u)}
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
      </Card>

      {/* ── Create user modal ───────────────────────── */}
      <Modal
        open={modal === "create"}
        onClose={closeModal}
        title="Add user"
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={closeModal} disabled={createBusy}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleCreate} disabled={createBusy}>
              {createBusy ? <><Spinner size="sm" inverse /> Creating…</> : "Create user"}
            </Button>
          </>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
          <FormField label="Email" htmlFor="cu-email" required error={createErrors.email}>
            <Input
              id="cu-email"
              type="email"
              value={createForm.email}
              onChange={(e) => {
                setCreateForm((f) => ({ ...f, email: e.target.value }));
                setCreateErrors((f) => ({ ...f, email: undefined }));
              }}
              placeholder="admin@example.com"
              invalid={!!createErrors.email}
              autoComplete="off"
            />
          </FormField>
          <FormField label="Name" htmlFor="cu-name">
            <Input
              id="cu-name"
              value={createForm.name}
              onChange={(e) => setCreateForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Optional display name"
            />
          </FormField>
          <FormField label="Password" htmlFor="cu-pw" required error={createErrors.password}>
            <Input
              id="cu-pw"
              type="password"
              value={createForm.password}
              onChange={(e) => {
                setCreateForm((f) => ({ ...f, password: e.target.value }));
                setCreateErrors((f) => ({ ...f, password: undefined }));
              }}
              placeholder="Minimum 8 characters"
              invalid={!!createErrors.password}
              autoComplete="new-password"
            />
          </FormField>
          <Toggle
            label="Active — allow this user to log in"
            checked={createForm.isActive}
            onChange={(e) => setCreateForm((f) => ({ ...f, isActive: e.target.checked }))}
          />
        </div>
      </Modal>

      {/* ── Edit user modal ─────────────────────────── */}
      <Modal
        open={modal === "edit"}
        onClose={closeModal}
        title="Edit user"
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={closeModal} disabled={editBusy}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleEdit} disabled={editBusy}>
              {editBusy ? <><Spinner size="sm" inverse /> Saving…</> : "Save changes"}
            </Button>
          </>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
          <FormField label="Email" htmlFor="eu-email" required error={editErrors.email}>
            <Input
              id="eu-email"
              type="email"
              value={editForm.email}
              onChange={(e) => {
                setEditForm((f) => ({ ...f, email: e.target.value }));
                setEditErrors((f) => ({ ...f, email: undefined }));
              }}
              invalid={!!editErrors.email}
              autoComplete="off"
            />
          </FormField>
          <FormField label="Name" htmlFor="eu-name">
            <Input
              id="eu-name"
              value={editForm.name}
              onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Optional display name"
            />
          </FormField>
          <Toggle
            label="Active — allow this user to log in"
            checked={editForm.isActive}
            onChange={(e) => setEditForm((f) => ({ ...f, isActive: e.target.checked }))}
          />
        </div>
      </Modal>

      {/* ── Change password modal ───────────────────── */}
      <Modal
        open={modal === "password"}
        onClose={closeModal}
        title={`Change password — ${selected?.email ?? ""}`}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={closeModal} disabled={pwBusy}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handlePassword} disabled={pwBusy}>
              {pwBusy ? <><Spinner size="sm" inverse /> Saving…</> : "Change password"}
            </Button>
          </>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
          <FormField label="New password" htmlFor="pw-new" required error={pwErrors.password}>
            <Input
              id="pw-new"
              type="password"
              value={pwForm.password}
              onChange={(e) => {
                setPwForm((f) => ({ ...f, password: e.target.value }));
                setPwErrors((f) => ({ ...f, password: undefined }));
              }}
              placeholder="Minimum 8 characters"
              invalid={!!pwErrors.password}
              autoComplete="new-password"
            />
          </FormField>
          <FormField label="Confirm password" htmlFor="pw-confirm" required error={pwErrors.confirm}>
            <Input
              id="pw-confirm"
              type="password"
              value={pwForm.confirm}
              onChange={(e) => {
                setPwForm((f) => ({ ...f, confirm: e.target.value }));
                setPwErrors((f) => ({ ...f, confirm: undefined }));
              }}
              placeholder="Repeat new password"
              invalid={!!pwErrors.confirm}
              autoComplete="new-password"
            />
          </FormField>
        </div>
      </Modal>

      {/* ── Delete confirmation modal ───────────────── */}
      <Modal
        open={modal === "delete"}
        onClose={closeModal}
        title="Delete user?"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={closeModal} disabled={deleteBusy}>
              Cancel
            </Button>
            <Button variant="danger" onClick={handleDelete} disabled={deleteBusy}>
              {deleteBusy ? <><Spinner size="sm" inverse /> Deleting…</> : "Delete user"}
            </Button>
          </>
        }
      >
        <p style={{ color: "var(--color-text-secondary)", margin: 0 }}>
          This will permanently delete{" "}
          <strong style={{ color: "var(--color-text-primary)" }}>{selected?.email}</strong>. This
          cannot be undone. You cannot delete the last remaining admin account.
        </p>
      </Modal>
    </>
  );
}
