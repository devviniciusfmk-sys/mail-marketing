import type { HTMLAttributes, ReactNode } from "react";

export interface CardProps extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
  title?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
}

/** Surface card with optional header (title + actions). */
export function Card({ title, actions, children, className, ...rest }: CardProps) {
  return (
    <div className={["ui-card", className].filter(Boolean).join(" ")} {...rest}>
      {(title || actions) && (
        <div className="ui-card__header">
          {title ? <h3 className="ui-card__title">{title}</h3> : <span />}
          {actions}
        </div>
      )}
      {children}
    </div>
  );
}
