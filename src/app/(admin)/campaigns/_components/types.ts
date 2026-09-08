// Serializable view shapes passed from the server page components to the client
// islands. Server components read via prisma (src/lib/db) and map Date -> ISO string
// so everything crossing the server/client boundary is plain JSON.
import type {
  CampaignStatus,
  CampaignContentType,
  CampaignSendStatus,
} from "@/lib/enums";

export type CampaignRow = {
  id: string;
  name: string;
  subject: string;
  status: CampaignStatus;
  templateName: string | null;
  listCount: number;
  sendCount: number;
  sentCount: number;
  failCount: number;
  scheduledAt: string | null;
  createdAt: string;
};

export type ListOption = { id: string; name: string; memberCount: number };
export type TemplateOption = { id: string; name: string; isDefault: boolean };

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
  listIds: string[];
};

export type CampaignSendView = {
  status: CampaignStatus;
  scheduledAt: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  sentCount: number;
  failCount: number;
  listCount: number;
};

export type RecipientRow = {
  id: string;
  email: string;
  name: string | null;
  status: CampaignSendStatus;
  attempts: number;
  lastError: string | null;
  skippedReason: string | null;
  sentAt: string | null;
};
