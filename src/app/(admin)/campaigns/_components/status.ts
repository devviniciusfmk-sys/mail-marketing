// Client-safe mirror of the campaign status rules. The authoritative copy lives in
// src/lib/campaigns.ts (server, imports prisma) and every mutating API route
// re-validates there — this copy only drives which buttons a client screen offers.
// Kept in sync with CONTRACT-SUMMARY §2.1 (LOCKED transitions).
import type { CampaignStatus } from "@/lib/enums";

const TRANSITIONS: Record<CampaignStatus, CampaignStatus[]> = {
  draft: ["scheduled", "sending"],
  scheduled: ["sending", "draft"],
  sending: ["sent", "paused", "failed"],
  paused: ["sending"],
  sent: [],
  failed: [],
};

export function canTransition(from: CampaignStatus, to: CampaignStatus): boolean {
  return from === to || TRANSITIONS[from]?.includes(to) === true;
}

/** Content is editable only before the campaign starts sending. */
export function isEditable(status: CampaignStatus): boolean {
  return status === "draft" || status === "scheduled";
}

/** Can the admin kick off materialization + sending right now? */
export function canSendNow(status: CampaignStatus): boolean {
  return status === "draft" || status === "scheduled";
}

export function canSchedule(status: CampaignStatus): boolean {
  return status === "draft" || status === "scheduled";
}

export function canPause(status: CampaignStatus): boolean {
  return status === "sending";
}

export function canResume(status: CampaignStatus): boolean {
  return status === "paused";
}

/** Sending has begun or finished — the report is meaningful. */
export function hasReport(status: CampaignStatus): boolean {
  return status === "sending" || status === "sent" || status === "paused" || status === "failed";
}
