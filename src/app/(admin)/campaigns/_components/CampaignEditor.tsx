"use client";

// SCREEN 11 — Campaign editor / compose (COMPLEX). Handles both create (no id) and
// edit (existing id). Fields per CONTRACT §A.6: name, subject, from name/email,
// template, target lists (campaign_lists), body + content_type, tracking toggles.
// Create -> POST /api/campaigns ; edit -> PATCH /api/campaigns/[id]. Editing is only
// permitted while the campaign is draft/scheduled (guarded server-side too).
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Card,
  FormField,
  Input,
  Textarea,
  Select,
  Toggle,
  Button,
  Checkbox,
  StatusPill,
  useToast,
} from "@/components/ui";
import { CAMPAIGN_CONTENT_TYPE, type CampaignContentType } from "@/lib/enums";
import { apiPost, apiPatch } from "./api";
import { formatNumber } from "./format";
import { isEditable } from "./status";
import type { CampaignEditorData, ListOption, TemplateOption } from "./types";

type Props = {
  data: CampaignEditorData;
  lists: ListOption[];
  templates: TemplateOption[];
};

type Errors = Partial<Record<"name" | "subject" | "fromEmail" | "bodyHtml" | "listIds", string>>;

const CONTENT_TYPE_LABELS: Record<CampaignContentType, string> = {
  html: "HTML",
  markdown: "Markdown",
  plain: "Plain text",
};

export function CampaignEditor({ data, lists, templates }: Props) {
  const router = useRouter();
  const toast = useToast();
  const editable = isEditable(data.status);

  const [name, setName] = useState(data.name);
  const [subject, setSubject] = useState(data.subject);
  const [fromName, setFromName] = useState(data.fromName);
  const [fromEmail, setFromEmail] = useState(data.fromEmail);
  const [templateId, setTemplateId] = useState<string>(data.templateId ?? "");
  const [contentType, setContentType] = useState<CampaignContentType>(data.contentType);
  const [bodyHtml, setBodyHtml] = useState(data.bodyHtml);
  const [bodyText, setBodyText] = useState(data.bodyText);
  const [trackOpens, setTrackOpens] = useState(data.trackOpens);
  const [trackClicks, setTrackClicks] = useState(data.trackClicks);
  const [listIds, setListIds] = useState<string[]>(data.listIds);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState<"draft" | "schedule" | null>(null);

  function toggleList(id: string) {
    setListIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function validate(): Errors {
    const e: Errors = {};
    if (!name.trim()) e.name = "Give the campaign an internal name.";
    if (!subject.trim()) e.subject = "A subject line is required.";
    if (fromEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fromEmail.trim()))
      e.fromEmail = "Enter a valid email address.";
    if (!bodyHtml.trim()) e.bodyHtml = "Add some content to send.";
    return e;
  }

  function buildPayload() {
    return {
      name: name.trim(),
      subject: subject.trim(),
      fromName: fromName.trim() || null,
      fromEmail: fromEmail.trim() || null,
      templateId: templateId || null,
      bodyHtml,
      bodyText: bodyText.trim() || null,
      contentType,
      trackOpens,
      trackClicks,
      listIds,
    };
  }

  async function save(next: "draft" | "schedule") {
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      toast.error("Check the form", "Some required fields need your attention.");
      return;
    }
    setSaving(next);
    const payload = buildPayload();
    const res = data.id
      ? await apiPatch<{ id: string }>(`/api/campaigns/${data.id}`, payload)
      : await apiPost<{ id: string }>("/api/campaigns", payload);
    setSaving(null);

    if (!res.ok) {
      toast.error("Couldn't save campaign", res.error);
      return;
    }
    const id = res.data.id;
    toast.success("Campaign saved", data.id ? "Your changes were saved." : "Draft created.");
    if (next === "schedule") router.push(`/campaigns/${id}/send`);
    else {
      router.push(`/campaigns/${id}/edit`);
      router.refresh();
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
      {!editable && (
        <Card>
          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
            <StatusPill status={data.status} />
            <span style={{ color: "var(--color-text-secondary)" }}>
              This campaign has started sending and can no longer be edited.{" "}
              <Link href={`/campaigns/${data.id}/report`} style={{ color: "var(--color-link)" }}>
                View its report
              </Link>
              .
            </span>
          </div>
        </Card>
      )}

      <fieldset disabled={!editable} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
          {/* Details */}
          <Card title="Details">
            <FormField label="Campaign name" htmlFor="name" required error={errors.name}
              hint="Internal name — recipients never see it.">
              <Input id="name" value={name} invalid={!!errors.name}
                onChange={(e) => setName(e.target.value)} placeholder="October newsletter" />
            </FormField>
            <FormField label="Subject line" htmlFor="subject" required error={errors.subject}>
              <Input id="subject" value={subject} invalid={!!errors.subject}
                onChange={(e) => setSubject(e.target.value)} placeholder="What's new this month" />
            </FormField>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-4)" }}>
              <FormField label="From name" htmlFor="fromName" hint="Overrides the SMTP default.">
                <Input id="fromName" value={fromName} onChange={(e) => setFromName(e.target.value)}
                  placeholder="Acme Team" />
              </FormField>
              <FormField label="From email" htmlFor="fromEmail" error={errors.fromEmail}
                hint="Leave blank to use the SMTP default.">
                <Input id="fromEmail" type="email" value={fromEmail} invalid={!!errors.fromEmail}
                  onChange={(e) => setFromEmail(e.target.value)} placeholder="hello@acme.com" />
              </FormField>
            </div>
          </Card>

          {/* Audience */}
          <Card title="Audience">
            {lists.length === 0 ? (
              <p style={{ color: "var(--color-text-secondary)" }}>
                No lists yet —{" "}
                <Link href="/lists" style={{ color: "var(--color-link)" }}>create a list</Link> and add
                contacts before sending.
              </p>
            ) : (
              <>
                <p style={{ color: "var(--color-text-secondary)", marginTop: 0, marginBottom: "var(--space-3)" }}>
                  Pick one or more target lists. Recipients are de-duplicated across lists at send time.
                </p>
                <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
                  {lists.map((l) => (
                    <label key={l.id}
                      style={{ display: "flex", alignItems: "center", justifyContent: "space-between",
                        padding: "var(--space-2) var(--space-3)", border: "1px solid var(--color-border)",
                        borderRadius: "var(--radius-md)" }}>
                      <Checkbox label={l.name} checked={listIds.includes(l.id)}
                        onChange={() => toggleList(l.id)} />
                      <span style={{ color: "var(--color-text-muted)", fontSize: "var(--text-xs)" }}>
                        {formatNumber(l.memberCount)} members
                      </span>
                    </label>
                  ))}
                </div>
                {listIds.length === 0 && (
                  <p style={{ color: "var(--color-text-secondary)", fontSize: "var(--text-xs)", marginBottom: 0 }}>
                    No lists selected — you can save a draft now and choose lists before sending.
                  </p>
                )}
              </>
            )}
          </Card>

          {/* Content */}
          <Card title="Content">
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-4)" }}>
              <FormField label="Template" htmlFor="templateId"
                hint="Wraps your content in the template's {{ content }} slot.">
                <Select id="templateId" value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
                  <option value="">No template (raw body)</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}{t.isDefault ? " (default)" : ""}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField label="Content type" htmlFor="contentType">
                <Select id="contentType" value={contentType}
                  onChange={(e) => setContentType(e.target.value as CampaignContentType)}>
                  {CAMPAIGN_CONTENT_TYPE.map((ct) => (
                    <option key={ct} value={ct}>{CONTENT_TYPE_LABELS[ct]}</option>
                  ))}
                </Select>
              </FormField>
            </div>
            <FormField label="Body" htmlFor="bodyHtml" required error={errors.bodyHtml}
              hint="Placeholders: {{name}}, {{email}}, {{unsubscribe_url}}, {{tracking_pixel}}.">
              <Textarea id="bodyHtml" rows={12} value={bodyHtml} invalid={!!errors.bodyHtml}
                onChange={(e) => setBodyHtml(e.target.value)}
                placeholder={"<h1>Hi {{name}}</h1>\n<p>Your content here…</p>"} />
            </FormField>
            <FormField label="Plain-text alternative" htmlFor="bodyText"
              hint="Optional — shown by clients that can't render HTML.">
              <Textarea id="bodyText" rows={4} value={bodyText}
                onChange={(e) => setBodyText(e.target.value)}
                placeholder="Hi {{name}}, your content here…" />
            </FormField>
          </Card>

          {/* Tracking */}
          <Card title="Tracking">
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
              <Toggle label="Track opens (inject a tracking pixel)" checked={trackOpens}
                onChange={(e) => setTrackOpens(e.target.checked)} />
              <Toggle label="Track clicks (rewrite links through the redirect)" checked={trackClicks}
                onChange={(e) => setTrackClicks(e.target.checked)} />
            </div>
          </Card>
        </div>
      </fieldset>

      {editable && (
        <div style={{ display: "flex", gap: "var(--space-3)", justifyContent: "flex-end" }}>
          <Link href="/campaigns">
            <Button variant="secondary">Cancel</Button>
          </Link>
          <Button variant="primary" onClick={() => save("draft")} disabled={saving !== null}>
            {saving === "draft" ? "Saving…" : "Save draft"}
          </Button>
          <Button variant="brand" onClick={() => save("schedule")} disabled={saving !== null}>
            {saving === "schedule" ? "Saving…" : "Save & schedule"}
          </Button>
        </div>
      )}
    </div>
  );
}
