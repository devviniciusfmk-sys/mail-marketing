"use client";
import { useState, useEffect, useCallback } from "react";
import {
  PageHeader,
  Card,
  FormField,
  Input,
  Select,
  Button,
  Spinner,
  Toggle,
  useToast,
} from "@/components/ui";

type Security = "none" | "starttls" | "ssl";

type SmtpForm = {
  host: string;
  port: number;
  username: string;
  password: string;
  security: Security;
  fromName: string;
  fromEmail: string;
  maxConnections: number;
  ratePerMinute: number;
  isActive: boolean;
};

type FormErrors = Partial<Record<keyof SmtpForm, string>>;

const defaults: SmtpForm = {
  host: "",
  port: 587,
  username: "",
  password: "",
  security: "starttls",
  fromName: "",
  fromEmail: "",
  maxConnections: 2,
  ratePerMinute: 60,
  isActive: true,
};

function rowToForm(data: Record<string, unknown>): SmtpForm {
  return {
    host: (data.host as string) ?? "",
    port: (data.port as number) ?? 587,
    username: (data.username as string) ?? "",
    password: (data.password as string) ?? "",
    security: (data.security as Security) ?? "starttls",
    fromName: (data.fromName as string) ?? "",
    fromEmail: (data.fromEmail as string) ?? "",
    maxConnections: (data.maxConnections as number) ?? 2,
    ratePerMinute: (data.ratePerMinute as number) ?? 60,
    isActive: (data.isActive as boolean) ?? true,
  };
}

function validate(form: SmtpForm): FormErrors {
  const errs: FormErrors = {};
  if (!form.host.trim()) errs.host = "Host is required.";
  if (!form.port || form.port < 1 || form.port > 65535)
    errs.port = "Port must be between 1 and 65535.";
  if (!form.fromEmail.trim()) errs.fromEmail = "From email is required.";
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.fromEmail))
    errs.fromEmail = "Enter a valid email address.";
  if (form.maxConnections < 1 || form.maxConnections > 50)
    errs.maxConnections = "Must be between 1 and 50.";
  if (form.ratePerMinute < 1) errs.ratePerMinute = "Must be at least 1.";
  return errs;
}

export default function SettingsSmtpPage() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [form, setForm] = useState<SmtpForm>(defaults);
  const [errors, setErrors] = useState<FormErrors>({});
  const [passwordHasStored, setPasswordHasStored] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/settings/smtp");
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Failed to load");
      if (json.data) {
        setPasswordHasStored(json.data.password === "********");
        setForm(rowToForm(json.data));
      }
    } catch {
      toast.error("Could not load SMTP settings.");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  const set = <K extends keyof SmtpForm>(key: K, value: SmtpForm[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validate(form);
    if (Object.keys(errs).length) {
      setErrors(errs);
      return;
    }
    setSaving(true);
    try {
      const body: Record<string, unknown> = {
        host: form.host.trim(),
        port: form.port,
        username: form.username.trim() || null,
        security: form.security,
        fromName: form.fromName.trim() || null,
        fromEmail: form.fromEmail.trim(),
        maxConnections: form.maxConnections,
        ratePerMinute: form.ratePerMinute,
        isActive: form.isActive,
      };
      // Only send password if the user typed a new one (not the masked sentinel)
      if (form.password && form.password !== "********") {
        body.password = form.password;
      }
      const res = await fetch("/api/settings/smtp", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Save failed");
      setPasswordHasStored(json.data.password === "********");
      setForm(rowToForm(json.data));
      toast.success("SMTP settings saved.");
    } catch (err) {
      toast.error("Save failed", err instanceof Error ? err.message : "Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    try {
      const res = await fetch("/api/settings/smtp/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Test failed");
      toast.success("Test email sent!", `Delivered to ${json.data?.to ?? "your inbox"}.`);
    } catch (err) {
      toast.error("Test failed", err instanceof Error ? err.message : "Check your SMTP settings.");
    } finally {
      setTesting(false);
    }
  };

  if (loading) {
    return (
      <>
        <PageHeader title="SMTP Settings" subtitle="Configure outbound mail delivery." />
        <div style={{ display: "flex", justifyContent: "center", padding: "var(--space-10)" }}>
          <Spinner size="lg" label="Loading SMTP settings…" />
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="SMTP Settings"
        subtitle="Configure outbound mail delivery. Env vars seed defaults on boot and can be overridden here."
      />

      <form onSubmit={handleSave} noValidate>
        {/* Server */}
        <Card title="Server" style={{ marginBottom: "var(--space-6)" }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 120px", gap: "var(--space-4)" }}>
            <FormField label="Host" htmlFor="smtp-host" required error={errors.host}>
              <Input
                id="smtp-host"
                value={form.host}
                onChange={(e) => set("host", e.target.value)}
                placeholder="smtp.example.com"
                invalid={!!errors.host}
                autoComplete="off"
              />
            </FormField>
            <FormField label="Port" htmlFor="smtp-port" required error={errors.port}>
              <Input
                id="smtp-port"
                type="number"
                value={form.port}
                onChange={(e) => set("port", Number(e.target.value))}
                min={1}
                max={65535}
                invalid={!!errors.port}
              />
            </FormField>
          </div>
          <div style={{ marginTop: "var(--space-4)" }}>
            <FormField label="Security" htmlFor="smtp-security">
              <Select
                id="smtp-security"
                value={form.security}
                onChange={(e) => set("security", e.target.value as Security)}
              >
                <option value="starttls">STARTTLS (recommended, port 587)</option>
                <option value="ssl">SSL/TLS (port 465)</option>
                <option value="none">None (port 25)</option>
              </Select>
            </FormField>
          </div>
        </Card>

        {/* Authentication */}
        <Card title="Authentication" style={{ marginBottom: "var(--space-6)" }}>
          <FormField label="Username" htmlFor="smtp-username">
            <Input
              id="smtp-username"
              value={form.username}
              onChange={(e) => set("username", e.target.value)}
              placeholder="Leave blank if not required"
              autoComplete="username"
            />
          </FormField>
          <div style={{ marginTop: "var(--space-4)" }}>
          <FormField
            label="Password"
            htmlFor="smtp-password"
            hint={
              passwordHasStored
                ? "A password is stored. Enter a new value to replace it, or leave blank to keep the current one."
                : undefined
            }
          >
            <Input
              id="smtp-password"
              type="password"
              value={form.password === "********" ? "" : form.password}
              onChange={(e) => set("password", e.target.value)}
              placeholder={passwordHasStored ? "Enter new password to replace" : "Leave blank if not required"}
              autoComplete="new-password"
            />
          </FormField>
          </div>
        </Card>

        {/* Sender */}
        <Card title="Sender defaults" style={{ marginBottom: "var(--space-6)" }}>
          <FormField label="From name" htmlFor="smtp-from-name">
            <Input
              id="smtp-from-name"
              value={form.fromName}
              onChange={(e) => set("fromName", e.target.value)}
              placeholder="My Newsletter"
            />
          </FormField>
          <div style={{ marginTop: "var(--space-4)" }}>
            <FormField
              label="From email"
              htmlFor="smtp-from-email"
              required
              error={errors.fromEmail}
            >
              <Input
                id="smtp-from-email"
                type="email"
                value={form.fromEmail}
                onChange={(e) => set("fromEmail", e.target.value)}
                placeholder="hello@example.com"
                invalid={!!errors.fromEmail}
              />
            </FormField>
          </div>
        </Card>

        {/* Rate limits */}
        <Card title="Rate limits" style={{ marginBottom: "var(--space-6)" }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-4)" }}>
            <FormField
              label="Max connections"
              htmlFor="smtp-max-conn"
              hint="SMTP pool size (1–50)."
              error={errors.maxConnections}
            >
              <Input
                id="smtp-max-conn"
                type="number"
                value={form.maxConnections}
                onChange={(e) => set("maxConnections", Number(e.target.value))}
                min={1}
                max={50}
                invalid={!!errors.maxConnections}
              />
            </FormField>
            <FormField
              label="Rate per minute"
              htmlFor="smtp-rate"
              hint="Max emails sent per minute."
              error={errors.ratePerMinute}
            >
              <Input
                id="smtp-rate"
                type="number"
                value={form.ratePerMinute}
                onChange={(e) => set("ratePerMinute", Number(e.target.value))}
                min={1}
                invalid={!!errors.ratePerMinute}
              />
            </FormField>
          </div>
          <div style={{ marginTop: "var(--space-4)" }}>
            <Toggle
              label="Active — enable this SMTP configuration for sending"
              checked={form.isActive}
              onChange={(e) => set("isActive", e.target.checked)}
            />
          </div>
        </Card>

        {/* Actions */}
        <div style={{ display: "flex", gap: "var(--space-3)", alignItems: "center" }}>
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? (
              <>
                <Spinner size="sm" inverse /> Saving…
              </>
            ) : (
              "Save settings"
            )}
          </Button>
          <Button type="button" variant="secondary" onClick={handleTest} disabled={testing || saving}>
            {testing ? (
              <>
                <Spinner size="sm" /> Sending…
              </>
            ) : (
              "Send test email"
            )}
          </Button>
        </div>
      </form>
    </>
  );
}
