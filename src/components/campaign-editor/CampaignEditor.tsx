"use client";

// SCREEN 11 — Campaign compose editor (COMPLEX crown screen; shared by NEW + EDIT).
// Left: compose form (details, audience, content + template, tracking, delivery).
// Right: sticky LIVE PREVIEW — the composed body injected into the chosen
// template's {{ content }} slot, rendered in a sandboxed iframe (mirrors the
// template editor's approach). Saving routes through the server actions in
// src/app/(admin)/campaigns/mutations.ts (draft / schedule / send-now-enqueue).
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Card,
  FormField,
  Input,
  Textarea,
  Select,
  Toggle,
  Checkbox,
  Button,
  Badge,
  Tabs,
  StatusPill,
  Spinner,
  useToast,
} from "@/components/ui";
import { CAMPAIGN_CONTENT_TYPE, type CampaignContentType } from "@/lib/enums";
import { isEditable } from "@/lib/campaigns";
import {
  saveCampaignDraft,
  scheduleCampaign,
  sendCampaignNow,
} from "@/app/(admin)/campaigns/mutations";
import { buildPreviewHtml, buildPreviewSubject } from "./preview";
import type { CampaignEditorData, CampaignInput, ListOption, TemplateOption } from "./types";

type Props = {
  data: CampaignEditorData;
  lists: ListOption[];
  templates: TemplateOption[];
};

type SendMode = "now" | "schedule";
type Busy = "draft" | "schedule" | "send" | null;
type Errors = Partial<
  Record<"name" | "subject" | "fromEmail" | "bodyHtml" | "listIds" | "scheduledAt", string>
>;

const CONTENT_TYPE_LABELS: Record<CampaignContentType, string> = {
  html: "HTML",
  markdown: "Markdown",
  plain: "Plain text",
};

/** Turn an ISO string into a value the datetime-local input accepts (local tz). */
function isoToLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(
    d.getMinutes(),
  )}`;
}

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
  const [sendMode, setSendMode] = useState<SendMode>(data.status === "scheduled" ? "schedule" : "now");
  const [scheduledAt, setScheduledAt] = useState<string>(isoToLocalInput(data.scheduledAt));

  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState<Busy>(null);
  const [previewTab, setPreviewTab] = useState("preview");

  const selectedTemplate = useMemo(
    () => templates.find((t) => t.id === templateId) ?? null,
    [templates, templateId],
  );

  const previewHtml = useMemo(
    () =>
      buildPreviewHtml({
        bodyHtml,
        contentType,
        templateHtml: selectedTemplate?.bodyHtml ?? null,
      }),
    [bodyHtml, contentType, selectedTemplate],
  );
  const previewSubject = useMemo(() => buildPreviewSubject(subject), [subject]);

  const templateHasSlot = useMemo(
    () => !selectedTemplate || selectedTemplate.bodyHtml.includes("{{ content }}"),
    [selectedTemplate],
  );

  const totalRecipients = useMemo(
    () => lists.filter((l) => listIds.includes(l.id)).reduce((sum, l) => sum + l.memberCount, 0),
    [lists, listIds],
  );

  function toggleList(id: string) {
    setListIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function buildPayload(): CampaignInput {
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

  /** Shared field validation. `dispatch` = schedule/send also require an audience. */
  function validate(kind: Busy): Errors {
    const e: Errors = {};
    if (!name.trim()) e.name = "Give the campaign an internal name.";
    if (!subject.trim()) e.subject = "A subject line is required.";
    if (fromEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fromEmail.trim()))
      e.fromEmail = "Enter a valid email address.";
    if (!bodyHtml.trim()) e.bodyHtml = "Add some content to send.";
    if (kind === "schedule" || kind === "send") {
      if (listIds.length === 0) e.listIds = "Pick at least one target list.";
    }
    if (kind === "schedule") {
      if (!scheduledAt) e.scheduledAt = "Choose when to send.";
      else if (new Date(scheduledAt).getTime() <= Date.now())
        e.scheduledAt = "Schedule a time in the future.";
    }
    return e;
  }

  async function handleSaveDraft() {
    const e = validate("draft");
    setErrors(e);
    if (Object.keys(e).length) {
      toast.error("Check the form", "Some required fields need your attention.");
      return;
    }
    setBusy("draft");
    const res = await saveCampaignDraft(data.id, buildPayload());
    setBusy(null);
    if (!res.ok) {
      toast.error("Couldn't save draft", res.error);
      return;
    }
    toast.success("Draft saved", data.id ? "Your changes were saved." : "Draft created.");
    if (data.id) router.refresh();
    else {
      router.push(`/campaigns/${res.data.id}/edit`);
      router.refresh();
    }
  }

  async function handleDispatch() {
    const kind: Busy = sendMode === "schedule" ? "schedule" : "send";
    const e = validate(kind);
    setErrors(e);
    if (Object.keys(e).length) {
      toast.error("Check the form", "Some required fields need your attention.");
      return;
    }
    setBusy(kind);

    if (kind === "schedule") {
      const res = await scheduleCampaign(
        data.id,
        buildPayload(),
        new Date(scheduledAt).toISOString(),
      );
      setBusy(null);
      if (!res.ok) {
        toast.error("Couldn't schedule", res.error);
        return;
      }
      toast.success(
        "Campaign scheduled",
        `It will send at ${new Date(scheduledAt).toLocaleString()}.`,
      );
      router.push("/campaigns");
      router.refresh();
      return;
    }

    const res = await sendCampaignNow(data.id, buildPayload());
    setBusy(null);
    if (!res.ok) {
      toast.error("Couldn't send", res.error);
      return;
    }
    toast.success(
      "Sending started",
      `${res.data.queued.toLocaleString()} queued${
        res.data.skipped ? `, ${res.data.skipped.toLocaleString()} skipped` : ""
      }.`,
    );
    router.push(`/campaigns/${res.data.id}/report`);
    router.refresh();
  }

  const dispatchLabel = sendMode === "schedule" ? "Schedule send" : "Send now";

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)",
        gap: "var(--space-6)",
        alignItems: "start",
      }}
    >
      {/* ── Left: compose form ───────────────────────────────────────────── */}
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-5)" }}>
        {!editable && (
          <Card>
            <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
              <StatusPill status={data.status} />
              <span style={{ color: "var(--color-text-secondary)" }}>
                This campaign has started sending and can no longer be edited.{" "}
                {data.id && (
                  <Link href={`/campaigns/${data.id}/report`} style={{ color: "var(--color-link)" }}>
                    View its report
                  </Link>
                )}
                .
              </span>
            </div>
          </Card>
        )}

        <fieldset disabled={!editable} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-5)" }}>
            {/* Details */}
            <Card title="Details">
              <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
                <FormField
                  label="Campaign name"
                  htmlFor="name"
                  required
                  error={errors.name}
                  hint="Internal name — recipients never see it."
                >
                  <Input
                    id="name"
                    value={name}
                    invalid={!!errors.name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="October newsletter"
                    autoFocus
                  />
                </FormField>
                <FormField label="Subject line" htmlFor="subject" required error={errors.subject}
                  hint="Supports {{name}} and {{email}} merge tags.">
                  <Input
                    id="subject"
                    value={subject}
                    invalid={!!errors.subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="What's new this month"
                  />
                </FormField>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-4)" }}>
                  <FormField label="From name" htmlFor="fromName" hint="Overrides the SMTP default.">
                    <Input
                      id="fromName"
                      value={fromName}
                      onChange={(e) => setFromName(e.target.value)}
                      placeholder="Acme Team"
                    />
                  </FormField>
                  <FormField
                    label="From email"
                    htmlFor="fromEmail"
                    error={errors.fromEmail}
                    hint="Leave blank to use the SMTP default."
                  >
                    <Input
                      id="fromEmail"
                      type="email"
                      value={fromEmail}
                      invalid={!!errors.fromEmail}
                      onChange={(e) => setFromEmail(e.target.value)}
                      placeholder="hello@acme.com"
                    />
                  </FormField>
                </div>
              </div>
            </Card>

            {/* Audience */}
            <Card title="Audience">
              {lists.length === 0 ? (
                <p style={{ color: "var(--color-text-secondary)", margin: 0 }}>
                  No lists yet —{" "}
                  <Link href="/lists" style={{ color: "var(--color-link)" }}>
                    create a list
                  </Link>{" "}
                  and add contacts before sending.
                </p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
                  <p style={{ color: "var(--color-text-secondary)", margin: 0 }}>
                    Pick one or more target lists. Recipients are de-duplicated across lists at send
                    time.
                  </p>
                  <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
                    {lists.map((l) => (
                      <label
                        key={l.id}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          padding: "var(--space-2) var(--space-3)",
                          border: `1px solid ${
                            listIds.includes(l.id) ? "var(--color-brand)" : "var(--color-border)"
                          }`,
                          borderRadius: "var(--radius-md)",
                          background: listIds.includes(l.id) ? "#FFF8CC" : "var(--color-surface)",
                        }}
                      >
                        <Checkbox
                          label={l.name}
                          checked={listIds.includes(l.id)}
                          onChange={() => toggleList(l.id)}
                        />
                        <span style={{ color: "var(--color-text-muted)", fontSize: "var(--text-xs)" }}>
                          {l.memberCount.toLocaleString()} members
                        </span>
                      </label>
                    ))}
                  </div>
                  {errors.listIds ? (
                    <span className="ui-error">{errors.listIds}</span>
                  ) : listIds.length > 0 ? (
                    <span style={{ color: "var(--color-text-secondary)", fontSize: "var(--text-xs)" }}>
                      Up to {totalRecipients.toLocaleString()} recipients across{" "}
                      {listIds.length} {listIds.length === 1 ? "list" : "lists"} (before de-duplication
                      and suppression).
                    </span>
                  ) : (
                    <span style={{ color: "var(--color-text-secondary)", fontSize: "var(--text-xs)" }}>
                      No lists selected — you can save a draft now and choose lists before sending.
                    </span>
                  )}
                </div>
              )}
            </Card>

            {/* Content */}
            <Card title="Content">
              <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-4)" }}>
                  <FormField
                    label="Template"
                    htmlFor="templateId"
                    hint="Wraps your content in the template's {{ content }} slot."
                  >
                    <Select
                      id="templateId"
                      value={templateId}
                      onChange={(e) => setTemplateId(e.target.value)}
                    >
                      <option value="">No template (raw body)</option>
                      {templates.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                          {t.isDefault ? " (default)" : ""}
                        </option>
                      ))}
                    </Select>
                  </FormField>
                  <FormField label="Content type" htmlFor="contentType">
                    <Select
                      id="contentType"
                      value={contentType}
                      onChange={(e) => setContentType(e.target.value as CampaignContentType)}
                    >
                      {CAMPAIGN_CONTENT_TYPE.map((ct) => (
                        <option key={ct} value={ct}>
                          {CONTENT_TYPE_LABELS[ct]}
                        </option>
                      ))}
                    </Select>
                  </FormField>
                </div>

                {!templateHasSlot && (
                  <div
                    style={{
                      background: "var(--color-warning-bg)",
                      color: "var(--color-warning-fg)",
                      padding: "var(--space-2) var(--space-3)",
                      borderRadius: "var(--radius-md)",
                      fontSize: "var(--text-xs)",
                    }}
                  >
                    ⚠️ The selected template has no <code>{"{{ content }}"}</code> slot. Your body
                    won’t be injected — the template renders as-is.
                  </div>
                )}

                <FormField
                  label="Body"
                  htmlFor="bodyHtml"
                  required
                  error={errors.bodyHtml}
                  hint="Placeholders: {{name}}, {{email}}, {{unsubscribe_url}}, {{tracking_pixel}}."
                >
                  <Textarea
                    id="bodyHtml"
                    rows={14}
                    value={bodyHtml}
                    invalid={!!errors.bodyHtml}
                    onChange={(e) => setBodyHtml(e.target.value)}
                    spellCheck={false}
                    style={{
                      fontFamily: "var(--font-mono, ui-monospace, SFMono-Regular, Menlo, monospace)",
                      fontSize: "var(--text-xs)",
                      lineHeight: 1.6,
                    }}
                    placeholder={"<h1>Hi {{name}}</h1>\n<p>Your content here…</p>"}
                  />
                </FormField>
                <FormField
                  label="Plain-text alternative"
                  htmlFor="bodyText"
                  hint="Optional — shown by clients that can't render HTML. Derived from the HTML if blank."
                >
                  <Textarea
                    id="bodyText"
                    rows={4}
                    value={bodyText}
                    onChange={(e) => setBodyText(e.target.value)}
                    spellCheck={false}
                    placeholder="Hi {{name}}, your content here…"
                  />
                </FormField>
              </div>
            </Card>

            {/* Tracking */}
            <Card title="Tracking">
              <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
                <Toggle
                  label="Track opens (inject a tracking pixel)"
                  checked={trackOpens}
                  onChange={(e) => setTrackOpens(e.target.checked)}
                />
                <Toggle
                  label="Track clicks (rewrite links through the redirect)"
                  checked={trackClicks}
                  onChange={(e) => setTrackClicks(e.target.checked)}
                />
              </div>
            </Card>

            {/* Delivery */}
            <Card title="Delivery">
              <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
                <label
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: "var(--space-3)",
                    padding: "var(--space-3)",
                    border: `1px solid ${
                      sendMode === "now" ? "var(--color-brand)" : "var(--color-border)"
                    }`,
                    borderRadius: "var(--radius-md)",
                    background: sendMode === "now" ? "#FFF8CC" : "var(--color-surface)",
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="radio"
                    name="sendMode"
                    checked={sendMode === "now"}
                    onChange={() => setSendMode("now")}
                    style={{ marginTop: 3 }}
                  />
                  <span>
                    <span style={{ fontWeight: 500 }}>Send now</span>
                    <span
                      style={{
                        display: "block",
                        color: "var(--color-text-secondary)",
                        fontSize: "var(--text-xs)",
                      }}
                    >
                      Enqueue immediately — the send queue starts delivering right away.
                    </span>
                  </span>
                </label>

                <label
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: "var(--space-3)",
                    padding: "var(--space-3)",
                    border: `1px solid ${
                      sendMode === "schedule" ? "var(--color-brand)" : "var(--color-border)"
                    }`,
                    borderRadius: "var(--radius-md)",
                    background: sendMode === "schedule" ? "#FFF8CC" : "var(--color-surface)",
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="radio"
                    name="sendMode"
                    checked={sendMode === "schedule"}
                    onChange={() => setSendMode("schedule")}
                    style={{ marginTop: 3 }}
                  />
                  <span style={{ flex: 1 }}>
                    <span style={{ fontWeight: 500 }}>Schedule for later</span>
                    <span
                      style={{
                        display: "block",
                        color: "var(--color-text-secondary)",
                        fontSize: "var(--text-xs)",
                        marginBottom: sendMode === "schedule" ? "var(--space-2)" : 0,
                      }}
                    >
                      The queue worker delivers automatically at the chosen time.
                    </span>
                    {sendMode === "schedule" && (
                      <FormField label="Send at" htmlFor="scheduledAt" error={errors.scheduledAt}>
                        <Input
                          id="scheduledAt"
                          type="datetime-local"
                          value={scheduledAt}
                          invalid={!!errors.scheduledAt}
                          onChange={(e) => setScheduledAt(e.target.value)}
                        />
                      </FormField>
                    )}
                  </span>
                </label>
              </div>
            </Card>
          </div>
        </fieldset>

        {editable && (
          <div style={{ display: "flex", gap: "var(--space-3)", justifyContent: "flex-end" }}>
            <Link href="/campaigns" className="ui-btn ui-btn--secondary">
              Cancel
            </Link>
            <Button variant="secondary" onClick={handleSaveDraft} disabled={busy !== null}>
              {busy === "draft" && <Spinner size="sm" />}
              Save as draft
            </Button>
            <Button variant="brand" onClick={handleDispatch} disabled={busy !== null}>
              {(busy === "schedule" || busy === "send") && <Spinner size="sm" />}
              {dispatchLabel}
            </Button>
          </div>
        )}
      </div>

      {/* ── Right: live preview ──────────────────────────────────────────── */}
      <div
        style={{
          position: "sticky",
          top: "var(--space-4)",
          display: "flex",
          flexDirection: "column",
          gap: "var(--space-3)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "var(--space-3)",
          }}
        >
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

        {/* Subject preview bar — what lands in the inbox. */}
        <div
          style={{
            border: "1px solid var(--color-border)",
            borderRadius: "var(--radius-md)",
            padding: "var(--space-2) var(--space-3)",
            background: "var(--color-surface-raised)",
            fontSize: "var(--text-xs)",
            color: "var(--color-text-secondary)",
          }}
        >
          <span style={{ fontWeight: 600 }}>Subject: </span>
          <span style={{ color: "var(--color-text-primary)" }}>
            {previewSubject || <em style={{ color: "var(--color-text-muted)" }}>No subject yet</em>}
          </span>
          <span style={{ marginLeft: "var(--space-3)" }}>
            <span style={{ fontWeight: 600 }}>From: </span>
            {(fromName.trim() || "SMTP default")}
            {fromEmail.trim() ? ` <${fromEmail.trim()}>` : ""}
          </span>
        </div>

        {previewTab === "preview" ? (
          <div
            style={{
              border: "1px solid var(--color-border)",
              borderRadius: "var(--radius-lg)",
              overflow: "hidden",
              background: "#ffffff",
              height: 620,
            }}
          >
            <iframe
              title="Campaign preview"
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
              height: 620,
              overflow: "auto",
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
            }}
          >
            {previewHtml}
          </pre>
        )}
        <p style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--color-text-muted)" }}>
          Merge placeholders are filled with sample values and your body is injected into the
          template’s <code>{"{{ content }}"}</code> slot. Tracking pixels and link rewriting are
          applied only at send time.
        </p>
      </div>
    </div>
  );
}
