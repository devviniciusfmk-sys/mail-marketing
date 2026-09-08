// Locked enum values (contract §A). These mirror the Postgres CHECK constraints in
// prisma/migrations. Downstream code MUST import from here rather than hardcoding
// strings, so backend and screens agree. Changing a value is a breaking change.

export const CONTACT_STATUS = ["enabled", "unconfirmed", "unsubscribed", "bounced"] as const;
export type ContactStatus = (typeof CONTACT_STATUS)[number];

export const LIST_TYPE = ["public", "private"] as const;
export type ListType = (typeof LIST_TYPE)[number];

export const LIST_OPT_IN = ["single", "double"] as const; // double reserved (PR-1)
export type ListOptIn = (typeof LIST_OPT_IN)[number];

export const LIST_MEMBER_STATUS = ["unconfirmed", "confirmed", "unsubscribed"] as const;
export type ListMemberStatus = (typeof LIST_MEMBER_STATUS)[number];

export const TEMPLATE_TYPE = ["campaign", "transactional"] as const;
export type TemplateType = (typeof TEMPLATE_TYPE)[number];

export const CAMPAIGN_CONTENT_TYPE = ["html", "markdown", "plain"] as const;
export type CampaignContentType = (typeof CAMPAIGN_CONTENT_TYPE)[number];

export const CAMPAIGN_STATUS = [
  "draft",
  "scheduled",
  "sending",
  "sent",
  "paused",
  "failed",
] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUS)[number];

export const CAMPAIGN_SEND_STATUS = ["queued", "sending", "sent", "failed", "skipped"] as const;
export type CampaignSendStatus = (typeof CAMPAIGN_SEND_STATUS)[number];

export const EVENT_TYPE = ["open", "click"] as const;
export type EventType = (typeof EVENT_TYPE)[number];

export const UNSUBSCRIBE_SCOPE = ["global", "list"] as const;
export type UnsubscribeScope = (typeof UNSUBSCRIBE_SCOPE)[number];

export const SMTP_SECURITY = ["none", "starttls", "ssl"] as const;
export type SmtpSecurity = (typeof SMTP_SECURITY)[number];

export const USER_ROLE = ["admin"] as const;
export type UserRole = (typeof USER_ROLE)[number];

// Merge placeholders locked for v1 templates (contract §A.5).
export const TEMPLATE_PLACEHOLDERS = [
  "{{name}}",
  "{{email}}",
  "{{unsubscribe_url}}",
  "{{tracking_pixel}}",
  "{{ content }}",
] as const;
