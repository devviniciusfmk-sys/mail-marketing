export interface SpinnerProps {
  size?: "sm" | "md" | "lg";
  /** Use light colors on dark surfaces (e.g. inside a primary button). */
  inverse?: boolean;
  /** Accessible label; defaults to "Loading". */
  label?: string;
  className?: string;
}

/** Indeterminate loading spinner. Inline by default — pair with text or use for
 *  section-level loading (the DNA prefers inline spinners over full-page skeletons). */
export function Spinner({ size = "md", inverse, label = "Loading", className }: SpinnerProps) {
  return (
    <span
      role="status"
      aria-label={label}
      className={["ui-spinner", `ui-spinner--${size}`, inverse && "ui-spinner--inverse", className]
        .filter(Boolean)
        .join(" ")}
    />
  );
}
