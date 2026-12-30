// Dashboard page. Server component.
// Data comes from ./data (Prisma, read-only); this file does not query the database.
import { Card, Badge, Table, StatusPill, EmptyState } from "@/components/ui";
import type { StatusValue } from "@/components/ui";
import { getDashboardData } from "./data";
import styles from "./dashboard.module.css";

export const dynamic = "force-dynamic";

// ── Formatters ──────────────────────────────────────────────────────────────
const nf = new Intl.NumberFormat("en-US");
const df = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });
const dateHdr = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });

function pct(part: number, whole: number) {
  if (whole <= 0) return "—";
  return `${((part / whole) * 100).toFixed(1)}%`;
}
function pctNum(part: number, whole: number) {
  if (whole <= 0) return 0;
  return Math.min(100, (part / whole) * 100);
}

// ── Icon SVGs ───────────────────────────────────────────────────────────────
function IconUsers({ color }: { color: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style={{ color }}>
      <path d="M11 7a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM5 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm6 1c1.33 0 4 .67 4 2v1H7v-1c0-1.33 2.67-2 4-2ZM5 9c-.55 0-1.67.28-1.67 1v1H7v-1c0-.28-.1-.54-.26-.77C6.31 9.1 5.68 9 5 9Z" fill="currentColor" />
    </svg>
  );
}
function IconList({ color }: { color: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style={{ color }}>
      <rect x="2" y="3" width="2" height="2" rx="1" fill="currentColor"/>
      <rect x="6" y="3" width="8" height="2" rx="1" fill="currentColor"/>
      <rect x="2" y="7" width="2" height="2" rx="1" fill="currentColor"/>
      <rect x="6" y="7" width="8" height="2" rx="1" fill="currentColor"/>
      <rect x="2" y="11" width="2" height="2" rx="1" fill="currentColor"/>
      <rect x="6" y="11" width="8" height="2" rx="1" fill="currentColor"/>
    </svg>
  );
}
function IconCampaign({ color }: { color: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style={{ color }}>
      <path d="M2 4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4Zm2 0v1h8V4H4Zm0 3v1h8V7H4Zm0 3v1h5v-1H4Z" fill="currentColor"/>
    </svg>
  );
}
function IconMail({ color }: { color: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style={{ color }}>
      <path d="M2 4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4Zm2 0 4 3.5L12 4H4Zm8 2.5L8 9.5 4 6.5V12h8V6.5Z" fill="currentColor"/>
    </svg>
  );
}
function IconOpen({ color }: { color: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style={{ color }}>
      <path d="M8 3C4.686 3 2 5.686 2 9s2.686 6 6 6 6-2.686 6-6-2.686-6-6-6Zm0 10a4 4 0 1 1 0-8 4 4 0 0 1 0 8Zm0-6a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z" fill="currentColor"/>
    </svg>
  );
}
function IconClick({ color }: { color: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style={{ color }}>
      <path d="M6 2v8.586L4.707 9.293a1 1 0 0 0-1.414 1.414l3 3a1 1 0 0 0 1.414 0l5-5a1 1 0 0 0-1.414-1.414L8 10.586V2a1 1 0 0 0-2 0Z" fill="currentColor"/>
    </svg>
  );
}
function IconEmpty() {
  return (
    <svg className={styles.cardEmptyIcon} viewBox="0 0 36 36" fill="none">
      <rect width="36" height="36" rx="8" fill="currentColor" fillOpacity="0.06"/>
      <path d="M9 12h18M9 18h12M9 24h8" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
    </svg>
  );
}

// ── Donut chart helper ───────────────────────────────────────────────────────
const STATUS_DOT_COLORS: Record<string, string> = {
  enabled:      "#009E73",
  unconfirmed:  "#F9A235",
  unsubscribed: "#595959",
  bounced:      "#D63B2F",
};
const STATUS_LABELS: Record<string, string> = {
  enabled: "Enabled", unconfirmed: "Unconfirmed",
  unsubscribed: "Unsubscribed", bounced: "Bounced",
};

function buildDonutGradient(segments: Array<{ status: string; count: number }>, total: number) {
  if (total === 0) return "var(--color-surface-raised)";
  let cum = 0;
  const parts = segments.map(({ status, count }) => {
    const p = (count / total) * 100;
    const from = cum;
    cum += p;
    const col = STATUS_DOT_COLORS[status] ?? "#ccc";
    return `${col} ${from.toFixed(2)}% ${cum.toFixed(2)}%`;
  });
  return `conic-gradient(${parts.join(", ")})`;
}

// ── MeterRow component ───────────────────────────────────────────────────────
interface MeterProps {
  label: string;
  dotKey: string;
  value: number;
  of: number;
  fillKey: string;
}
function MeterRow({ label, dotKey, value, of: total, fillKey }: MeterProps) {
  const pctVal = pctNum(value, total);
  return (
    <div className={styles.meterRow}>
      <span className={styles.meterHead}>
        <span className={`${styles.meterDot} ${styles[`meterDot--${dotKey}`] ?? ""}`} />
        {label}
      </span>
      <span className={styles.track}>
        <span
          className={`${styles.fill} ${styles[`fill--${fillKey}`] ?? styles["fill--neutral"]}`}
          style={{ width: `${pctVal}%` }}
        />
      </span>
      <span className={styles.meterValue}>
        {nf.format(value)}
        {total > 0 && <span className={styles.meterPct}>{pct(value, total)}</span>}
      </span>
    </div>
  );
}

// ── FunnelStep component ─────────────────────────────────────────────────────
interface FunnelProps {
  label: string;
  dotKey: string;
  value: number;
  base: number;
  fillKey: string;
}
function FunnelStep({ label, dotKey, value, base, fillKey }: FunnelProps) {
  const p = pctNum(value, base);
  return (
    <div className={styles.funnelStep}>
      <div className={styles.funnelHeader}>
        <span className={styles.funnelLabel}>
          <span className={`${styles.meterDot} ${styles[`meterDot--${dotKey}`] ?? ""}`} />
          {label}
        </span>
        <span>
          <span className={styles.funnelNum}>{nf.format(value)}</span>
          {base > 0 && value !== base && (
            <span className={styles.funnelPct}> · {pct(value, base)}</span>
          )}
        </span>
      </div>
      <div className={styles.track}>
        <span
          className={`${styles.fill} ${styles[`fill--${fillKey}`] ?? styles["fill--neutral"]}`}
          style={{ width: `${p}%` }}
        />
      </div>
    </div>
  );
}

// ── Main page ────────────────────────────────────────────────────────────────
export default async function DashboardPage() {
  const data = await getDashboardData();
  const { totals, sends, engagement, contactsByStatus, recentCampaigns, topLists } = data;

  const isFresh = totals.contacts === 0 && totals.lists === 0 && totals.campaigns === 0;
  const today = dateHdr.format(new Date());

  const openRate = pct(engagement.uniqueOpens, sends.delivered);
  const clickRate = pct(engagement.uniqueClicks, sends.delivered);

  const donutGradient = buildDonutGradient(contactsByStatus, totals.contacts);
  const topListMax = topLists[0]?.memberCount || 1;

  return (
    <>
      {/* ── Header ── */}
      <div style={{ marginBottom: "var(--space-6)" }}>
        <h1 style={{
          fontSize: "var(--text-xl)",
          fontWeight: "var(--font-weight-bold)",
          color: "var(--color-text-primary)",
          margin: 0,
          letterSpacing: "var(--tracking-tight)",
        }}>
          Dashboard
        </h1>
        <p className={styles.headerDate}>{today}</p>
      </div>

      {isFresh ? (
        <EmptyState
          icon="📊"
          title="Nothing here yet"
          description="Add contacts, create a list, and send your first campaign — stats appear here automatically."
        />
      ) : (
        <div className={styles.sections}>

          {/* ── KPI tiles ── */}
          <div className={styles.kpiGrid}>

            <div className={`${styles.kpiCard} ${styles["kpiCard--brand"]}`}>
              <div className={styles.kpiIcon} style={{ background: "#FFF9CC" }}>
                <IconUsers color="#b8950a" />
              </div>
              <div className={styles.kpiValue}>{nf.format(totals.contacts)}</div>
              <div className={styles.kpiLabel}>Contacts</div>
              {totals.newContacts30d > 0 && (
                <div className={`${styles.kpiDelta} ${styles["kpiDelta--up"]}`}>
                  ↑ +{nf.format(totals.newContacts30d)} in 30 days
                </div>
              )}
            </div>

            <div className={`${styles.kpiCard} ${styles["kpiCard--info"]}`}>
              <div className={styles.kpiIcon} style={{ background: "#E5F5F6" }}>
                <IconList color="#007C89" />
              </div>
              <div className={styles.kpiValue}>{nf.format(totals.lists)}</div>
              <div className={styles.kpiLabel}>Lists</div>
            </div>

            <div className={`${styles.kpiCard} ${totals.activeCampaigns > 0 ? styles["kpiCard--warning"] : ""}`}>
              <div className={styles.kpiIcon} style={{ background: "#FFF4E0" }}>
                <IconCampaign color="#d97706" />
              </div>
              <div className={styles.kpiValue}>{nf.format(totals.campaigns)}</div>
              <div className={styles.kpiLabel}>Campaigns</div>
              {totals.activeCampaigns > 0 && (
                <div className={`${styles.kpiDelta} ${styles["kpiDelta--warning"]}`}>
                  ● {nf.format(totals.activeCampaigns)} active
                </div>
              )}
            </div>

            <div className={`${styles.kpiCard} ${styles["kpiCard--success"]}`}>
              <div className={styles.kpiIcon} style={{ background: "#E6F7F2" }}>
                <IconMail color="#009E73" />
              </div>
              <div className={styles.kpiValue}>{nf.format(sends.delivered)}</div>
              <div className={styles.kpiLabel}>Delivered</div>
            </div>

            <div className={`${styles.kpiCard} ${styles["kpiCard--info"]}`}>
              <div className={styles.kpiIcon} style={{ background: "#E5F5F6" }}>
                <IconOpen color="#007C89" />
              </div>
              <div className={styles.kpiValue}>{openRate}</div>
              <div className={styles.kpiLabel}>Open rate</div>
              {engagement.totalOpens > 0 && (
                <div className={styles.kpiDelta}>
                  {nf.format(engagement.totalOpens)} total opens
                </div>
              )}
            </div>

            <div className={`${styles.kpiCard} ${styles["kpiCard--purple"]}`}>
              <div className={styles.kpiIcon} style={{ background: "#F3F0FF" }}>
                <IconClick color="#7c3aed" />
              </div>
              <div className={styles.kpiValue}>{clickRate}</div>
              <div className={styles.kpiLabel}>Click rate</div>
              {engagement.totalClicks > 0 && (
                <div className={styles.kpiDelta}>
                  {nf.format(engagement.totalClicks)} total clicks
                </div>
              )}
            </div>
          </div>

          {/* ── Main 2-col grid ── */}
          <div className={styles.mainGrid}>

            {/* ── Left column ── */}
            <div className={styles.column}>

              {/* Recent campaigns */}
              <Card title="Recent campaigns">
                {recentCampaigns.length === 0 ? (
                  <div className={styles.cardEmpty}>
                    <IconEmpty />
                    <span className={styles.cardEmptyText}>
                      No campaigns yet — create one to start sending.
                    </span>
                  </div>
                ) : (
                  <div className={styles.tableWrap}>
                    <Table>
                      <thead>
                        <tr>
                          <th>Campaign</th>
                          <th>Status</th>
                          <th className="ui-table__num">Sent</th>
                          <th className="ui-table__num">Failed</th>
                          <th className="ui-table__num">Date</th>
                        </tr>
                      </thead>
                      <tbody>
                        {recentCampaigns.map((c) => (
                          <tr key={c.id}>
                            <td>
                              <span className={styles.campaignName}>{c.name}</span>
                              <span className={styles.campaignSubject}>{c.subject}</span>
                            </td>
                            <td>
                              <StatusPill status={c.status as StatusValue} />
                            </td>
                            <td className="ui-table__num">{nf.format(c.sentCount)}</td>
                            <td className="ui-table__num"
                              style={c.failCount > 0 ? { color: "#D63B2F", fontWeight: 600 } : undefined}>
                              {c.failCount > 0 ? nf.format(c.failCount) : "—"}
                            </td>
                            <td className="ui-table__num" style={{ color: "var(--color-text-muted)" }}>
                              {df.format(c.createdAt)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </Table>
                  </div>
                )}
              </Card>

              {/* Send queue breakdown */}
              <Card title="Send queue">
                {sends.total === 0 ? (
                  <div className={styles.cardEmpty}>
                    <IconEmpty />
                    <span className={styles.cardEmptyText}>No emails queued yet.</span>
                  </div>
                ) : (
                  <div className={styles.meterList}>
                    {sends.byStatus.map((s) => (
                      <MeterRow
                        key={s.status}
                        label={s.status.charAt(0).toUpperCase() + s.status.slice(1)}
                        dotKey={s.status}
                        value={s.count}
                        of={sends.total}
                        fillKey={s.status}
                      />
                    ))}
                  </div>
                )}
              </Card>
            </div>

            {/* ── Right sidebar ── */}
            <div className={styles.column}>

              {/* Contacts donut chart */}
              <Card title="Contacts by status">
                {totals.contacts === 0 ? (
                  <div className={styles.cardEmpty}>
                    <IconEmpty />
                    <span className={styles.cardEmptyText}>No contacts yet.</span>
                  </div>
                ) : (
                  <div className={styles.donutSection}>
                    <div className={styles.donutWrap}>
                      <div className={styles.donut} style={{ background: donutGradient }} />
                      <div className={styles.donutHole}>
                        <span className={styles.donutTotal}>{nf.format(totals.contacts)}</span>
                        <span className={styles.donutHoleLabel}>total</span>
                      </div>
                    </div>
                    <div className={styles.donutLegend}>
                      {contactsByStatus.map(({ status, count }) => (
                        count > 0 ? (
                          <div key={status} className={styles.legendRow}>
                            <span
                              className={styles.legendDot}
                              style={{ background: STATUS_DOT_COLORS[status] ?? "#ccc" }}
                            />
                            <span className={styles.legendLabel}>
                              {STATUS_LABELS[status] ?? status}
                            </span>
                            <span className={styles.legendValue}>
                              {nf.format(count)}
                              <span className={styles.meterPct}> · {pct(count, totals.contacts)}</span>
                            </span>
                          </div>
                        ) : null
                      ))}
                    </div>
                  </div>
                )}
              </Card>

              {/* Delivery & engagement funnel */}
              <Card title="Delivery & engagement">
                {sends.delivered === 0 ? (
                  <div className={styles.cardEmpty}>
                    <IconEmpty />
                    <span className={styles.cardEmptyText}>
                      Engagement appears once emails are delivered.
                    </span>
                  </div>
                ) : (
                  <div className={styles.funnelList}>
                    <FunnelStep
                      label="Delivered"
                      dotKey="delivered"
                      value={sends.delivered}
                      base={sends.delivered}
                      fillKey="delivered"
                    />
                    <FunnelStep
                      label="Opened"
                      dotKey="open"
                      value={engagement.uniqueOpens}
                      base={sends.delivered}
                      fillKey="open"
                    />
                    <FunnelStep
                      label="Clicked"
                      dotKey="click"
                      value={engagement.uniqueClicks}
                      base={sends.delivered}
                      fillKey="click"
                    />
                  </div>
                )}
              </Card>

              {/* Top lists */}
              <Card title="Top lists">
                {topLists.length === 0 ? (
                  <div className={styles.cardEmpty}>
                    <IconEmpty />
                    <span className={styles.cardEmptyText}>
                      No lists yet — create one to segment your audience.
                    </span>
                  </div>
                ) : (
                  <div>
                    {topLists.map((l) => (
                      <div key={l.id} className={styles.listItem}>
                        <span className={styles.listItemName}>{l.name}</span>
                        <Badge tone={l.type === "public" ? "info" : "neutral"} dot={false}>
                          {l.type}
                        </Badge>
                        <div className={styles.listMiniBar}>
                          <div
                            className={styles.listMiniFill}
                            style={{ width: `${pctNum(l.memberCount, topListMax)}%` }}
                          />
                        </div>
                        <span className={styles.listItemCount}>{nf.format(l.memberCount)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
