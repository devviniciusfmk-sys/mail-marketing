import type { ReactNode } from "react";

export interface TabItem {
  /** Stable id used as the controlled value. */
  id: string;
  label: ReactNode;
}

export interface TabsProps {
  items: TabItem[];
  /** Currently-active tab id. */
  value: string;
  onChange: (id: string) => void;
  className?: string;
}

/** Horizontal tab strip (controlled). Renders an ARIA tablist; the parent owns
 *  the active id and renders the corresponding panel below. */
export function Tabs({ items, value, onChange, className }: TabsProps) {
  return (
    <div className={["ui-tabs", className].filter(Boolean).join(" ")} role="tablist">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          aria-selected={item.id === value}
          className="ui-tab"
          onClick={() => onChange(item.id)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
