import type { ReactNode } from "react";

export interface PaginationProps {
  /** 1-based current page. */
  page: number;
  /** Total number of pages. */
  pageCount: number;
  onPageChange: (page: number) => void;
  /** Optional left-aligned summary, e.g. "1–20 of 340". */
  info?: ReactNode;
  /** How many numbered buttons to show around the current page (default 5). */
  siblingWindow?: number;
  className?: string;
}

function pageWindow(page: number, pageCount: number, size: number): number[] {
  if (pageCount <= size) {
    return Array.from({ length: pageCount }, (_, i) => i + 1);
  }
  const half = Math.floor(size / 2);
  let start = Math.max(1, page - half);
  const end = Math.min(pageCount, start + size - 1);
  start = Math.max(1, end - size + 1);
  return Array.from({ length: end - start + 1 }, (_, i) => start + i);
}

/** Numbered pager with prev/next. Purely controlled: the parent owns `page`.
 *  Right-aligned per the data-table pattern; pass `info` for the record range. */
export function Pagination({
  page,
  pageCount,
  onPageChange,
  info,
  siblingWindow = 5,
  className,
}: PaginationProps) {
  if (pageCount <= 1 && !info) return null;
  const pages = pageWindow(page, pageCount, siblingWindow);
  const go = (p: number) => {
    if (p >= 1 && p <= pageCount && p !== page) onPageChange(p);
  };

  return (
    <nav className={["ui-pagination", className].filter(Boolean).join(" ")} aria-label="Pagination">
      {info != null && <span className="ui-pagination__info">{info}</span>}
      <button
        type="button"
        className="ui-pagination__btn"
        onClick={() => go(page - 1)}
        disabled={page <= 1}
        aria-label="Previous page"
      >
        ‹
      </button>
      {pages[0] > 1 && <span aria-hidden>…</span>}
      {pages.map((p) => (
        <button
          key={p}
          type="button"
          className="ui-pagination__btn"
          onClick={() => go(p)}
          aria-current={p === page ? "page" : undefined}
        >
          {p}
        </button>
      ))}
      {pages[pages.length - 1] < pageCount && <span aria-hidden>…</span>}
      <button
        type="button"
        className="ui-pagination__btn"
        onClick={() => go(page + 1)}
        disabled={page >= pageCount}
        aria-label="Next page"
      >
        ›
      </button>
    </nav>
  );
}
