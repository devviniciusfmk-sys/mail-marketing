import type { ReactNode } from "react";

export type BadgeTone = "neutral" | "success" | "warning" | "danger" | "info" | "brand";

export interface BadgeProps {
  tone?: BadgeTone;
  /** Show the leading colored dot (default true). */
  dot?: boolean;
  /** Numeric/count styling: no uppercase, tabular figures. */
  count?: boolean;
  children: ReactNode;
  className?: string;
}

/** Generic labelled badge for non-status tags (types, counts, categories).
 *  For campaign/contact/send status use <StatusPill> instead — it maps the
 *  locked enum values to the token status pairs. */
export function Badge({ tone = "neutral", dot = true, count, children, className }: BadgeProps) {
  return (
    <span
      className={["ui-badge", `ui-badge--${tone}`, !dot && "ui-badge--dotless", count && "ui-badge--count", className]
        .filter(Boolean)
        .join(" ")}
    >
      {children}
    </span>
  );
}
