// View + payload shapes for the campaign compose editor (SCREEN 11).
// Server pages read via prisma and map Date -> ISO string so everything crossing
// the server/client boundary is plain JSON. The editor's server actions live in
// src/app/(admin)/campaigns/mutations.ts and consume CampaignInput.
import type { CampaignStatus, CampaignContentType } from "@/lib/enums";

/** A target list, with its confirmed-member count for the audience picker. */
export type ListOption = { id: string; name: string; memberCount: number };

/** A reusable wrapper template. `bodyHtml` is shipped so the live preview can
 *  inject the campaign body into the template's {{ content }} slot client-side. */
export type TemplateOption = {
  id: string;
  name: string;
  isDefault: boolean;
  bodyHtml: string;
};

/** Pre-filled editor state (new = blank, edit = existing campaign). */
export type CampaignEditorData = {
  id: string | null;
  name: string;
  subject: string;
  fromName: string;
  fromEmail: string;
  templateId: string | null;
  bodyHtml: string;
  bodyText: string;
  contentType: CampaignContentType;
  trackOpens: boolean;
  trackClicks: boolean;
  status: CampaignStatus;
  /** ISO string, or null when never scheduled. */
  scheduledAt: string | null;
  listIds: string[];
};

/** The payload every mutation (draft / schedule / send-now) receives. */
export type CampaignInput = {
  name: string;
  subject: string;
  fromName: string | null;
  fromEmail: string | null;
  templateId: string | null;
  bodyHtml: string;
  bodyText: string | null;
  contentType: CampaignContentType;
  trackOpens: boolean;
  trackClicks: boolean;
  listIds: string[];
};
