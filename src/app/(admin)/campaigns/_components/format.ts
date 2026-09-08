// Pure presentation helpers shared by campaign screens (server + client safe — no
// directive, no server imports). Dates are formatted in a fixed UTC locale so the
// server render and client hydration agree (no hydration mismatch).

const DATE_FMT = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  year: "numeric",
  month: "short",
  day: "numeric",
});

const DATETIME_FMT = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** "Sep 7, 2026" — empty string for null/invalid. */
export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return "";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "";
  return DATE_FMT.format(d);
}

/** "Sep 7, 2026, 02:30 PM UTC" — empty string for null/invalid. */
export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return "";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "";
  return `${DATETIME_FMT.format(d)} UTC`;
}

/** "12,345" thousand-separated integer. */
export function formatNumber(n: number | null | undefined): string {
  if (n == null || Number.isNaN(n)) return "0";
  return n.toLocaleString("en-US");
}

/** Rate as "48.3%" — guards divide-by-zero. */
export function formatRate(numerator: number, denominator: number): string {
  if (!denominator) return "—";
  return `${((numerator / denominator) * 100).toFixed(1)}%`;
}

/**
 * Convert an ISO timestamp to the value shape a <input type="datetime-local">
 * expects (YYYY-MM-DDTHH:mm) in UTC. Empty string when absent.
 */
export function toDatetimeLocalValue(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (x: number) => String(x).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(
    d.getUTCHours(),
  )}:${pad(d.getUTCMinutes())}`;
}

/** Interpret a datetime-local value (treated as UTC) as an ISO string. */
export function datetimeLocalToIso(value: string): string | null {
  if (!value) return null;
  // Append :00Z so the value is parsed as UTC rather than local time.
  const withZone = value.length === 16 ? `${value}:00Z` : `${value}Z`;
  const d = new Date(withZone);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
