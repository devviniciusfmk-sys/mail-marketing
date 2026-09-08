import type { ReactNode } from "react";

export interface StatTileProps {
  label: ReactNode;
  value: ReactNode;
  /** Optional trend delta, e.g. "+12%". */
  delta?: ReactNode;
  direction?: "up" | "down";
  className?: string;
}

/** Headline counter tile for the dashboard. Grid helper: wrap tiles in
 *  <div className="ui-stat-grid"> for a responsive auto-fit layout. */
export function StatTile({ label, value, delta, direction, className }: StatTileProps) {
  return (
    <div className={["ui-stat", className].filter(Boolean).join(" ")}>
      <span className="ui-stat__label">{label}</span>
      <span className="ui-stat__value">{value}</span>
      {delta != null && (
        <span
          className={["ui-stat__delta", direction && `ui-stat__delta--${direction}`]
            .filter(Boolean)
            .join(" ")}
        >
          {delta}
        </span>
      )}
    </div>
  );
}

/** Responsive grid wrapper for StatTiles. */
export function StatGrid({ children }: { children: ReactNode }) {
  return <div className="ui-stat-grid">{children}</div>;
}
