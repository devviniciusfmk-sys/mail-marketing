"use client";

import { useState, useRef, useTransition, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Card,
  Button,
  FormField,
  Input,
  Textarea,
  Select,
  Toggle,
  Tabs,
  Badge,
  Spinner,
  useToast,
} from "@/components/ui";
import { TEMPLATE_TYPE, TEMPLATE_PLACEHOLDERS } from "@/lib/enums";
import { createTemplate, updateTemplate } from "./actions";
import type { TemplateRow } from "./types";

type TemplateType = (typeof TEMPLATE_TYPE)[number];

type EditorForm = {
  name: string;
  type: TemplateType;
  subject: string;
  bodyHtml: string;
  bodyText: string;
  isDefault: boolean;
};

const STARTER_HTML = `<!doctype html>
<html>
  <body style="margin:0;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif;color:#18181b">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr>
        <td align="center" style="padding:32px 16px">
          <table role="presentation" width="600" cellpadding="0" cellspacing="0"
                 style="background:#ffffff;border-radius:8px;overflow:hidden">
            <tr>
              <td style="padding:32px">
                <p style="margin:0 0 16px">Hi {{name}},</p>
                {{ content }}
              </td>
            </tr>
            <tr>
              <td style="padding:16px 32px;background:#fafafa;font-size:12px;color:#71717a">
                You are receiving this because you subscribed with {{email}}.
                <a href="{{unsubscribe_url}}">Unsubscribe</a>.
                {{tracking_pixel}}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

const SAMPLE_CONTENT = `<h1 style="margin:0 0 12px;font-size:22px">Your campaign content goes here</h1>
<p style="margin:0 0 12px">This paragraph is a placeholder for the campaign body that will be injected into the <code>{{ content }}</code> slot at send time.</p>
<p style="margin:0"><a href="https://example.com" style="color:#2563eb">A sample link</a></p>`;

function fromTemplate(t: TemplateRow): EditorForm {
  return {
    name: t.name,
    type: (TEMPLATE_TYPE.includes(t.type as TemplateType) ? t.type : "campaign") as TemplateType,
    subject: t.subject ?? "",
    bodyHtml: t.bodyHtml,
    bodyText: t.bodyText ?? "",
    isDefault: t.isDefault,
  };
}

/** Client-side preview substitution that mirrors src/lib/render.ts placeholder rules
 *  with sample values. Preview only; the real render happens server-side at send. */
function renderPreview(bodyHtml: string): string {
  let html = bodyHtml || "";
  html = html.replace(/\{\{\s*content\s*\}\}/g, SAMPLE_CONTENT);
  const map: Record<string, string> = {
    name: "Ada Lovelace",
    email: "ada@example.com",
    unsubscribe_url: "#unsubscribe",
    tracking_pixel: "",
  };
  html = html.replace(
    /\{\{\s*(name|email|unsubscribe_url|tracking_pixel)\s*\}\}/g,
    (_m, key: string) => (key in map ? map[key] : _m),
  );
  return html;
}

export function TemplateEditor({
  mode,
  template,
}: {
  mode: "new" | "edit";
  template?: TemplateRow;
}) {
  const router = useRouter();
  const toast = useToast();
  const [isPending, startTransition] = useTransition();
  const htmlRef = useRef<HTMLTextAreaElement>(null);

  const [form, setForm] = useState<EditorForm>(
    template ? fromTemplate(template) : { name: "", type: "campaign", subject: "", bodyHtml: STARTER_HTML, bodyText: "", isDefault: false },
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [previewTab, setPreviewTab] = useState("preview");

  const hasContentSlot = useMemo(
    () => /\{\{\s*content\s*\}\}/.test(form.bodyHtml),
    [form.bodyHtml],
  );

  const previewHtml = useMemo(() => renderPreview(form.bodyHtml), [form.bodyHtml]);

  function set<K extends keyof EditorForm>(key: K, value: EditorForm[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  /** Insert a placeholder token at the caret position in the HTML textarea. */
  function insertPlaceholder(token: string) {
    const el = htmlRef.current;
    if (!el) {
      set("bodyHtml", form.bodyHtml + token);
      return;
    }
    const start = el.selectionStart ?? form.bodyHtml.length;
    const end = el.selectionEnd ?? form.bodyHtml.length;
    const next = form.bodyHtml.slice(0, start) + token + form.bodyHtml.slice(end);
    set("bodyHtml", next);
    // Restore focus + caret just after the inserted token.
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + token.length;
      el.setSelectionRange(pos, pos);
    });
  }

  function validate(): string | null {
    if (!form.name.trim()) return "Name is required.";
    if (!form.bodyHtml.trim()) return "Template body (HTML) is required.";
    return null;
  }

  function handleSave() {
    const err = validate();
    if (err) {
      setFormError(err);
      return;
    }
    setFormError(null);

    const payload = {
      name: form.name.trim(),
      type: form.type,
      subject: form.subject.trim() ? form.subject.trim() : null,
      bodyHtml: form.bodyHtml,
      bodyText: form.bodyText.trim() ? form.bodyText.trim() : null,
      isDefault: form.isDefault,
    };

    startTransition(async () => {
      const res =
        mode === "edit" && template
          ? await updateTemplate(template.id, payload)
          : await createTemplate(payload);
      if (res.ok) {
        toast.success(
          mode === "edit" ? "Template saved" : "Template created",
          `"${form.name.trim()}" has been ${mode === "edit" ? "updated" : "created"}.`,
        );
        router.push("/templates");
        router.refresh();
      } else {
        setFormError(res.error);
        toast.error(mode === "edit" ? "Failed to save" : "Failed to create", res.error);
      }
    });
  }

  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: "var(--space-6)", alignItems: "start" }}>
      {/* ── Left: editor form ─────────────────────────────────────────── */}
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-5)" }}>
        {formError && (
          <div
            role="alert"
            style={{
              background: "var(--color-danger-bg)",
              color: "var(--color-danger-fg)",
              padding: "var(--space-3) var(--space-4)",
              borderRadius: "var(--radius-md)",
              fontSize: "var(--text-sm)",
            }}
          >
            {formError}
          </div>
        )}

        <Card title="Details">
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            <FormField label="Name" htmlFor="tpl-name" required>
              <Input
                id="tpl-name"
                value={form.name}
                onChange={(e) => set("name", e.target.value)}
                placeholder="e.g. Newsletter wrapper"
                invalid={formError !== null && !form.name.trim()}
                autoFocus
              />
            </FormField>

            <FormField
              label="Type"
              htmlFor="tpl-type"
              hint="v1 campaigns use “Campaign”. Transactional is reserved for future use."
            >
              <Select
                id="tpl-type"
                value={form.type}
                onChange={(e) => set("type", e.target.value as TemplateType)}
              >
                <option value="campaign">Campaign</option>
                <option value="transactional">Transactional</option>
              </Select>
            </FormField>

            <FormField
              label="Default subject"
              htmlFor="tpl-subject"
              hint="Optional. Used as the fallback subject for campaigns using this template."
            >
              <Input
                id="tpl-subject"
                value={form.subject}
                onChange={(e) => set("subject", e.target.value)}
                placeholder="e.g. News from {{name}}"
              />
            </FormField>

            <Toggle
              label="Set as default template for new campaigns"
              checked={form.isDefault}
              onChange={(e) => set("isDefault", e.target.checked)}
            />
          </div>
        </Card>

        <Card title="HTML body">
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
            <div>
              <div
                style={{
                  fontSize: "var(--text-xs)",
                  color: "var(--color-text-muted)",
                  marginBottom: "var(--space-2)",
                }}
              >
                Insert a merge placeholder:
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
                {TEMPLATE_PLACEHOLDERS.map((ph) => (
                  <Button
                    key={ph}
                    size="sm"
                    variant="secondary"
                    onClick={() => insertPlaceholder(ph)}
                    type="button"
                  >
                    {ph}
                  </Button>
                ))}
              </div>
            </div>

            <FormField
              label="HTML"
              htmlFor="tpl-html"
              required
              error={formError !== null && !form.bodyHtml.trim() ? "Template body is required." : undefined}
            >
              <Textarea
                id="tpl-html"
                ref={htmlRef}
                rows={18}
                value={form.bodyHtml}
                onChange={(e) => set("bodyHtml", e.target.value)}
                invalid={formError !== null && !form.bodyHtml.trim()}
                spellCheck={false}
                style={{ fontFamily: "var(--font-mono, ui-monospace, SFMono-Regular, Menlo, monospace)", fontSize: "var(--text-xs)", lineHeight: 1.6 }}
                placeholder="Paste or write the wrapping HTML. Use {{ content }} where the campaign body goes."
              />
            </FormField>

            {!hasContentSlot && (
              <div
                style={{
                  background: "var(--color-warning-bg)",
                  color: "var(--color-warning-fg)",
                  padding: "var(--space-2) var(--space-3)",
                  borderRadius: "var(--radius-md)",
                  fontSize: "var(--text-xs)",
                }}
              >
                ⚠️ This template has no <code>{"{{ content }}"}</code> slot. Campaign bodies won’t be
                injected — the template will render as-is. Add the slot unless that’s intentional.
              </div>
            )}
          </div>
        </Card>

        <Card title="Plain-text alternative">
          <FormField
            label="Plain text"
            htmlFor="tpl-text"
            hint="Optional. Sent as the text/plain part. Left blank, a text version is derived from the HTML."
          >
            <Textarea
              id="tpl-text"
              rows={6}
              value={form.bodyText}
              onChange={(e) => set("bodyText", e.target.value)}
              spellCheck={false}
              placeholder="Optional plain-text version of the email."
            />
          </FormField>
        </Card>

        <div style={{ display: "flex", gap: "var(--space-3)" }}>
          <Button variant="primary" onClick={handleSave} disabled={isPending}>
            {isPending && <Spinner size="sm" inverse />}
            {mode === "edit" ? "Save changes" : "Create template"}
          </Button>
          <Link href="/templates" className="ui-btn ui-btn--secondary">
            Cancel
          </Link>
        </div>
      </div>

      {/* ── Right: preview ────────────────────────────────────────────── */}
      <div style={{ position: "sticky", top: "var(--space-4)", display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--space-3)" }}>
          <Tabs
            value={previewTab}
            onChange={setPreviewTab}
            items={[
              { id: "preview", label: "Preview" },
              { id: "source", label: "Rendered source" },
            ]}
          />
          <Badge tone="info" dot={false}>
            Sample data
          </Badge>
        </div>

        {previewTab === "preview" ? (
          <div
            style={{
              border: "1px solid var(--color-border)",
              borderRadius: "var(--radius-lg)",
              overflow: "hidden",
              background: "#ffffff",
              height: 640,
            }}
          >
            <iframe
              title="Template preview"
              srcDoc={previewHtml}
              sandbox=""
              style={{ width: "100%", height: "100%", border: 0, background: "#ffffff" }}
            />
          </div>
        ) : (
          <pre
            style={{
              margin: 0,
              padding: "var(--space-4)",
              border: "1px solid var(--color-border)",
              borderRadius: "var(--radius-lg)",
              background: "var(--color-surface-raised)",
              color: "var(--color-text-primary)",
              fontFamily: "var(--font-mono, ui-monospace, SFMono-Regular, Menlo, monospace)",
              fontSize: "var(--text-xs)",
              lineHeight: 1.6,
              height: 640,
              overflow: "auto",
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
            }}
          >
            {previewHtml}
          </pre>
        )}
        <p style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--color-text-muted)" }}>
          Placeholders are filled with sample values and the <code>{"{{ content }}"}</code> slot shows
          example campaign content. Tracking pixels and link rewriting are applied only at send time.
        </p>
      </div>
    </div>
  );
}
