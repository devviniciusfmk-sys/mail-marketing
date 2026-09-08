import type {
  CampaignStatus,
  ContactStatus,
  CampaignSendStatus,
  ListMemberStatus,
} from "@/lib/enums";

// Every status value that maps to a .ui-badge--<value> modifier in components.css.
export type StatusValue =
  | CampaignStatus
  | ContactStatus
  | CampaignSendStatus
  | ListMemberStatus
  | "archived";

const LABELS: Record<string, string> = {
  // Campaign
  draft: "Draft",
  scheduled: "Scheduled",
  sending: "Sending",
  sent: "Sent",
  paused: "Paused",
  failed: "Failed",
  archived: "Archived",
  // Send queue
  queued: "Queued",
  skipped: "Skipped",
  // Contact / list member
  enabled: "Enabled",
  confirmed: "Confirmed",
  unconfirmed: "Unconfirmed",
  unsubscribed: "Unsubscribed",
  bounced: "Bounced",
};

export interface StatusPillProps {
  status: StatusValue;
  /** Hide the leading status dot. */
  dotless?: boolean;
  className?: string;
}

/** Semantic status pill. The color pairing is driven entirely by the token layer
 *  (--status-*-bg / --status-*-fg) so it stays in sync with the campaign state
 *  machine. Unknown statuses fall back to neutral styling. */
export function StatusPill({ status, dotless, className }: StatusPillProps) {
  const label = LABELS[status] ?? status;
  return (
    <span
      className={["ui-badge", `ui-badge--${status}`, dotless && "ui-badge--dotless", className]
        .filter(Boolean)
        .join(" ")}
    >
      {label}
    </span>
  );
}
