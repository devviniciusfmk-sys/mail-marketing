import type {
  ButtonHTMLAttributes,
  ReactNode,
  TableHTMLAttributes,
  ThHTMLAttributes,
} from "react";

function cx(...p: (string | false | undefined)[]) {
  return p.filter(Boolean).join(" ");
}

export interface TableProps extends TableHTMLAttributes<HTMLTableElement> {
  children: ReactNode;
}

/** Data table primitive. Wraps the <table> in an overflow container so wide
 *  tables scroll horizontally instead of breaking the page layout.
 *
 *  Compose with plain <thead>/<tbody>/<tr>/<th>/<td>; the .ui-table styles cover
 *  header background, row borders, hover, and aria-selected row highlighting.
 *  Use <td className="ui-table__num"> for right-aligned numeric cells, and the
 *  SortableTh / RowActions / IconButton helpers below for interactive columns. */
export function Table({ children, className, ...rest }: TableProps) {
  return (
    <div className="ui-table-wrap">
      <table className={cx("ui-table", className)} {...rest}>
        {children}
      </table>
    </div>
  );
}

export type SortDirection = "asc" | "desc";

export interface SortableThProps extends ThHTMLAttributes<HTMLTableCellElement> {
  /** True when this column is the current sort key. */
  active?: boolean;
  /** Current sort direction (only meaningful when active). */
  direction?: SortDirection;
  /** Fired when the header is clicked/activated to request a sort toggle. */
  onSort?: () => void;
  children: ReactNode;
}

/** Sortable column header. Renders an accessible button-like <th> that reports
 *  aria-sort and an up/down caret. The parent owns sort state; this only signals
 *  intent via onSort. */
export function SortableTh({
  active,
  direction = "asc",
  onSort,
  children,
  className,
  ...rest
}: SortableThProps) {
  const ariaSort = active ? (direction === "asc" ? "ascending" : "descending") : "none";
  return (
    <th
      className={cx("ui-th--sortable", active && "ui-th--active", className)}
      aria-sort={ariaSort}
      onClick={onSort}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSort?.();
        }
      }}
      tabIndex={0}
      role="columnheader"
      {...rest}
    >
      <span className="ui-th__sort">
        {children}
        <span className="ui-th__sort-icon" aria-hidden>
          {active ? (direction === "asc" ? "▲" : "▼") : "↕"}
        </span>
      </span>
    </th>
  );
}

/** Right-aligned container for per-row action buttons. Hidden until row hover
 *  (or keyboard focus within the row) per the design DNA. Place inside the last
 *  <td> of a row; add className="ui-td--actions" to that <td>. */
export function RowActions({ children }: { children: ReactNode }) {
  return <span className="ui-row-actions">{children}</span>;
}

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Required for accessibility — announced to screen readers. */
  label: string;
  tone?: "default" | "danger";
}

/** Compact square icon-only button for table row actions and toolbars.
 *  Always pass `label` for the accessible name. */
export function IconButton({
  label,
  tone = "default",
  className,
  children,
  type = "button",
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      className={cx("ui-icon-btn", tone === "danger" && "ui-icon-btn--danger", className)}
      aria-label={label}
      title={label}
      {...rest}
    >
      {children}
    </button>
  );
}
