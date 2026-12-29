// Campaign report page: opens, clicks, unsubscribes, bounces and per-recipient rows.
// Server component: aggregates delivery + engagement via campaignReport() (src/lib/
// campaigns, read-only) and the first page of recipient rows via prisma, then renders
// headline StatTiles + the client <RecipientsTable> for filtering/pagination.
import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { campaignReport } from "@/lib/campaigns";
import {
  PageHeader,
  Button,
  Card,
  StatTile,
  StatGrid,
  StatusPill,
  EmptyState,
} from "@/components/ui";
import type { CampaignStatus, CampaignSendStatus } from "@/lib/enums";
import { RecipientsTable } from "../../_components/RecipientsTable";
import { hasReport, isEditable } from "../../_components/status";
import { formatNumber, formatRate, formatDateTime } from "../../_components/format";
import type { RecipientRow } from "../../_components/types";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 25;

export default async function CampaignReportPage({ params: pendingParams }: { params: Promise<{ id: string }> }) {
  const params = await pendingParams;
  const campaign = await prisma.campaign.findUnique({
    where: { id: params.id },
    select: {
      id: true,
      name: true,
      subject: true,
      status: true,
      startedAt: true,
      finishedAt: true,
    },
  });
  if (!campaign) notFound();

  const status = campaign.status as CampaignStatus;

  // Before a campaign starts sending there is nothing to report on yet.
  if (!hasReport(status)) {
    return (
      <>
        <PageHeader
          title={`Report: ${campaign.name}`}
          subtitle="Delivery and engagement metrics."
          actions={
            <Link href={`/campaigns/${campaign.id}/send`}>
              <Button variant="primary">Schedule / send</Button>
            </Link>
          }
        />
        <EmptyState
          icon="📊"
          title="No report yet"
          description="This campaign hasn't started sending. Schedule or send it, then open the report to track opens, clicks, and delivery."
          action={
            <Link href={`/campaigns/${campaign.id}/send`}>
              <Button variant="brand">Go to send</Button>
            </Link>
          }
        />
      </>
    );
  }

  const [report, sends, total] = await Promise.all([
    campaignReport(campaign.id),
    prisma.campaignSend.findMany({
      where: { campaignId: campaign.id },
      include: { contact: { select: { email: true, name: true } } },
      orderBy: { createdAt: "asc" },
      take: PAGE_SIZE,
    }),
    prisma.campaignSend.count({ where: { campaignId: campaign.id } }),
  ]);

  const t = report.totals;
  const initialRows: RecipientRow[] = sends.map((s) => ({
    id: s.id,
    email: s.contact?.email ?? s.email,
    name: s.contact?.name ?? null,
    status: s.status as CampaignSendStatus,
    attempts: s.attempts,
    lastError: s.lastError,
    skippedReason: s.skippedReason,
    sentAt: s.sentAt ? s.sentAt.toISOString() : null,
  }));

  return (
    <>
      <PageHeader
        title={`Report: ${campaign.name}`}
        subtitle={campaign.subject}
        actions={
          <div className="ui-page-header__actions">
            {isEditable(status) && (
              <Link href={`/campaigns/${campaign.id}/edit`}>
                <Button variant="secondary">Edit</Button>
              </Link>
            )}
            <Link href={`/campaigns/${campaign.id}/send`}>
              <Button variant="secondary">Send controls</Button>
            </Link>
          </div>
        }
      />

      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
        <Card>
          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-4)", flexWrap: "wrap" }}>
            <StatusPill status={status} />
            {campaign.startedAt && (
              <span style={{ color: "var(--color-text-secondary)" }}>
                Started {formatDateTime(campaign.startedAt.toISOString())}
              </span>
            )}
            {campaign.finishedAt && (
              <span style={{ color: "var(--color-text-secondary)" }}>
                Finished {formatDateTime(campaign.finishedAt.toISOString())}
              </span>
            )}
          </div>
        </Card>

        <StatGrid>
          <StatTile label="Recipients" value={formatNumber(t.recipients)} />
          <StatTile
            label="Sent"
            value={formatNumber(t.sent)}
            delta={`${formatRate(t.sent, t.recipients)} of recipients`}
            direction="up"
          />
          <StatTile
            label="Unique opens"
            value={formatNumber(t.uniqueOpens)}
            delta={`${formatRate(t.uniqueOpens, t.sent)} open rate`}
            direction="up"
          />
          <StatTile
            label="Unique clicks"
            value={formatNumber(t.uniqueClicks)}
            delta={`${formatRate(t.uniqueClicks, t.sent)} click rate`}
            direction="up"
          />
          <StatTile
            label="Unsubscribes"
            value={formatNumber(t.unsubscribes)}
            delta={`${formatRate(t.unsubscribes, t.sent)} of sent`}
            direction="down"
          />
          <StatTile
            label="Failed / skipped"
            value={formatNumber(t.failed + t.skipped)}
            delta={`${formatNumber(t.failed)} failed · ${formatNumber(t.skipped)} skipped`}
            direction="down"
          />
        </StatGrid>

        <Card title="Engagement detail">
          <div style={{ display: "flex", gap: "var(--space-10)", flexWrap: "wrap" }}>
            <div>
              <div style={{ fontSize: "var(--text-xs)", color: "var(--color-text-secondary)", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                Total opens
              </div>
              <div style={{ fontSize: "var(--text-lg)", fontWeight: 700 }}>{formatNumber(t.opens)}</div>
            </div>
            <div>
              <div style={{ fontSize: "var(--text-xs)", color: "var(--color-text-secondary)", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                Total clicks
              </div>
              <div style={{ fontSize: "var(--text-lg)", fontWeight: 700 }}>{formatNumber(t.clicks)}</div>
            </div>
            <div>
              <div style={{ fontSize: "var(--text-xs)", color: "var(--color-text-secondary)", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                Still queued
              </div>
              <div style={{ fontSize: "var(--text-lg)", fontWeight: 700 }}>{formatNumber(t.queued)}</div>
            </div>
          </div>
        </Card>

        <Card title="Recipient activity">
          <RecipientsTable campaignId={campaign.id} initial={initialRows} initialTotal={total} />
        </Card>
      </div>
    </>
  );
}
