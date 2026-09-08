import type { ReactNode } from "react";

export interface EmptyStateProps {
  /** Emoji or icon node shown above the title. */
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  /** Primary call-to-action, typically a <Button>. */
  action?: ReactNode;
  className?: string;
}

/** Empty / zero-data state used across list screens (no campaigns, no contacts…). */
export function EmptyState({ icon = "📭", title, description, action, className }: EmptyStateProps) {
  return (
    <div className={["ui-empty", className].filter(Boolean).join(" ")}>
      <div className="ui-empty__icon" aria-hidden>
        {icon}
      </div>
      <h3 className="ui-empty__title">{title}</h3>
      {description && <p className="ui-empty__desc">{description}</p>}
      {action}
    </div>
  );
}
