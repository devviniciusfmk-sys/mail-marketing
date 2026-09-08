"use client";

// SCREEN 12 — Campaign schedule / send. Actions are offered strictly per the locked
// status transitions (mirrored client-side in ./status; the API re-validates each):
//   draft/scheduled -> schedule a datetime, unschedule, send now, send test
//   sending         -> pause, live sent/fail counters
//   paused          -> resume
//   sent/failed     -> terminal, link to report only
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Card,
  FormField,
  Input,
  Button,
  StatusPill,
  Modal,
  useToast,
} from "@/components/ui";
import { apiPost } from "./api";
import { formatDateTime, formatNumber, toDatetimeLocalValue, datetimeLocalToIso } from "./format";
import {
  canSchedule,
  canSendNow,
  canPause,
  canResume,
  hasReport,
} from "./status";
import type { CampaignSendView } from "./types";

export function SendPanel({
  campaignId,
  campaignName,
  adminEmail,
  view,
}: {
  campaignId: string;
  campaignName: string;
  adminEmail: string;
  view: CampaignSendView;
}) {
  const router = useRouter();
  const toast = useToast();

  const [scheduleAt, setScheduleAt] = useState(toDatetimeLocalValue(view.scheduledAt));
  const [testEmail, setTestEmail] = useState(adminEmail);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmSend, setConfirmSend] = useState(false);

  const noLists = view.listCount === 0;

  async function run(action: string, url: string, body?: unknown) {
    setBusy(action);
    const res = await apiPost(url, body);
    setBusy(null);
    return res;
  }

  async function onSchedule() {
    const iso = datetimeLocalToIso(scheduleAt);
    if (!iso) return toast.error("Pick a time", "Choose a future date and time to schedule.");
    if (new Date(iso).getTime() <= Date.now())
      return toast.error("Pick a future time", "The scheduled time must be in the future.");
    const res = await run("schedule", `/api/campaigns/${campaignId}/schedule`, { scheduledAt: iso });
    if (res.ok) {
      toast.success("Campaign scheduled", `Will send at ${formatDateTime(iso)}.`);
      router.refresh();
    } else toast.error("Couldn't schedule", res.error);
  }

  async function onUnschedule() {
    const res = await run("unschedule", `/api/campaigns/${campaignId}/schedule`, { scheduledAt: null });
    if (res.ok) {
      toast.success("Schedule cleared", "The campaign is back to draft.");
      setScheduleAt("");
      router.refresh();
    } else toast.error("Couldn't unschedule", res.error);
  }

  async function onSendNow() {
    setConfirmSend(false);
    const res = await run("send", `/api/campaigns/${campaignId}/send`);
    if (res.ok) {
      toast.success("Sending started", "Recipients were queued; the worker is now delivering.");
      router.refresh();
    } else toast.error("Couldn't start sending", res.error);
  }

  async function onTest() {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(testEmail.trim()))
      return toast.error("Invalid email", "Enter a valid address for the test send.");
    const res = await run("test", `/api/campaigns/${campaignId}/test`, { to: testEmail.trim() });
    if (res.ok) toast.success("Test sent", `A test copy went to ${testEmail.trim()}.`);
    else toast.error("Test failed", res.error);
  }

  async function onPause() {
    const res = await run("pause", `/api/campaigns/${campaignId}/pause`);
    if (res.ok) {
      toast.success("Paused", "The worker stopped picking this campaign's recipients.");
      router.refresh();
    } else toast.error("Couldn't pause", res.error);
  }

  async function onResume() {
    const res = await run("resume", `/api/campaigns/${campaignId}/resume`);
    if (res.ok) {
      toast.success("Resumed", "Sending continues with the remaining recipients.");
      router.refresh();
    } else toast.error("Couldn't resume", res.error);
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
      <Card title="Status">
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-4)", flexWrap: "wrap" }}>
          <StatusPill status={view.status} />
          {view.scheduledAt && view.status === "scheduled" && (
            <span style={{ color: "var(--color-text-secondary)" }}>
              Scheduled for <strong>{formatDateTime(view.scheduledAt)}</strong>
            </span>
          )}
          {view.startedAt && (
            <span style={{ color: "var(--color-text-secondary)" }}>
              Started {formatDateTime(view.startedAt)}
            </span>
          )}
          {view.finishedAt && (
            <span style={{ color: "var(--color-text-secondary)" }}>
              Finished {formatDateTime(view.finishedAt)}
            </span>
          )}
        </div>
        {(view.status === "sending" || view.status === "paused" || view.status === "sent" || view.status === "failed") && (
          <div style={{ display: "flex", gap: "var(--space-6)", marginTop: "var(--space-4)" }}>
            <div>
              <div style={{ fontSize: "var(--text-xs)", color: "var(--color-text-secondary)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Sent</div>
              <div style={{ fontSize: "var(--text-xl)", fontWeight: 700 }}>{formatNumber(view.sentCount)}</div>
            </div>
            <div>
              <div style={{ fontSize: "var(--text-xs)", color: "var(--color-text-secondary)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Failed</div>
              <div style={{ fontSize: "var(--text-xl)", fontWeight: 700 }}>{formatNumber(view.failCount)}</div>
            </div>
          </div>
        )}
      </Card>

      {noLists && canSendNow(view.status) && (
        <Card>
          <p style={{ margin: 0, color: "var(--color-text-secondary)" }}>
            This campaign has no target lists yet.{" "}
            <Link href={`/campaigns/${campaignId}/edit`} style={{ color: "var(--color-link)" }}>
              Add an audience
            </Link>{" "}
            before scheduling or sending.
          </p>
        </Card>
      )}

      {/* Schedule + send now — draft/scheduled only */}
      {canSchedule(view.status) && (
        <Card title="Schedule">
          <FormField label="Send at" htmlFor="scheduleAt" hint="Times are in UTC. Leave empty to send manually.">
            <Input id="scheduleAt" type="datetime-local" value={scheduleAt}
              onChange={(e) => setScheduleAt(e.target.value)} />
          </FormField>
          <div style={{ display: "flex", gap: "var(--space-3)", flexWrap: "wrap" }}>
            <Button variant="primary" onClick={onSchedule} disabled={busy !== null || noLists}>
              {busy === "schedule" ? "Scheduling…" : view.status === "scheduled" ? "Reschedule" : "Schedule send"}
            </Button>
            {view.status === "scheduled" && (
              <Button variant="secondary" onClick={onUnschedule} disabled={busy !== null}>
                {busy === "unschedule" ? "Clearing…" : "Unschedule"}
              </Button>
            )}
          </div>
        </Card>
      )}

      {canSendNow(view.status) && (
        <Card title="Send now">
          <p style={{ marginTop: 0, color: "var(--color-text-secondary)" }}>
            Materialize recipients and begin delivering immediately — suppressed contacts
            (unsubscribed, bounced) are skipped automatically.
          </p>
          <Button variant="brand" onClick={() => setConfirmSend(true)} disabled={busy !== null || noLists}>
            {busy === "send" ? "Starting…" : "Send now"}
          </Button>
        </Card>
      )}

      {/* Test send — available while editable (before terminal states) */}
      {canSendNow(view.status) && (
        <Card title="Send a test">
          <FormField label="Test recipient" htmlFor="testEmail" hint="Renders exactly like a real send; does not touch recipient records.">
            <Input id="testEmail" type="email" value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)} placeholder="you@example.com" />
          </FormField>
          <Button variant="secondary" onClick={onTest} disabled={busy !== null}>
            {busy === "test" ? "Sending test…" : "Send test email"}
          </Button>
        </Card>
      )}

      {/* Pause / resume */}
      {(canPause(view.status) || canResume(view.status)) && (
        <Card title="Delivery control">
          <div style={{ display: "flex", gap: "var(--space-3)" }}>
            {canPause(view.status) && (
              <Button variant="secondary" onClick={onPause} disabled={busy !== null}>
                {busy === "pause" ? "Pausing…" : "Pause sending"}
              </Button>
            )}
            {canResume(view.status) && (
              <Button variant="primary" onClick={onResume} disabled={busy !== null}>
                {busy === "resume" ? "Resuming…" : "Resume sending"}
              </Button>
            )}
          </div>
        </Card>
      )}

      {hasReport(view.status) && (
        <Card>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--space-4)" }}>
            <span style={{ color: "var(--color-text-secondary)" }}>
              Track opens, clicks, and delivery for this campaign.
            </span>
            <Link href={`/campaigns/${campaignId}/report`}>
              <Button variant="primary">View report</Button>
            </Link>
          </div>
        </Card>
      )}

      <Modal
        open={confirmSend}
        onClose={() => setConfirmSend(false)}
        title="Send this campaign now?"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmSend(false)}>Cancel</Button>
            <Button variant="brand" onClick={onSendNow}>Send now</Button>
          </>
        }
      >
        <strong>{campaignName}</strong> will be queued to every eligible contact across its{" "}
        {formatNumber(view.listCount)} target {view.listCount === 1 ? "list" : "lists"}. Sending
        can be paused but not un-sent.
      </Modal>
    </div>
  );
}
