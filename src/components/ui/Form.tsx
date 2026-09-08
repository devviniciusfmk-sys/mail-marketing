import { forwardRef } from "react";
import type {
  InputHTMLAttributes,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
  ReactNode,
} from "react";

function cx(...p: (string | false | undefined)[]) {
  return p.filter(Boolean).join(" ");
}

/* ─── Field wrapper (label + control + hint/error) ──────────────────────────── */
export interface FieldProps {
  label?: ReactNode;
  htmlFor?: string;
  required?: boolean;
  hint?: ReactNode;
  error?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function Field({ label, htmlFor, required, hint, error, children, className }: FieldProps) {
  return (
    <div className={cx("ui-field", className)}>
      {label && (
        <label className="ui-label" htmlFor={htmlFor}>
          {label}
          {required && <span className="ui-label__req" aria-hidden>*</span>}
        </label>
      )}
      {children}
      {error ? (
        <span className="ui-error">{error}</span>
      ) : hint ? (
        <span className="ui-hint">{hint}</span>
      ) : null}
    </div>
  );
}

/* ─── Input ─────────────────────────────────────────────────────────────────── */
export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
}
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { invalid, className, ...rest },
  ref
) {
  return (
    <input
      ref={ref}
      className={cx("ui-input", className)}
      aria-invalid={invalid || undefined}
      {...rest}
    />
  );
});

/* ─── Textarea ──────────────────────────────────────────────────────────────── */
export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
}
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { invalid, className, ...rest },
  ref
) {
  return (
    <textarea
      ref={ref}
      className={cx("ui-textarea", className)}
      aria-invalid={invalid || undefined}
      {...rest}
    />
  );
});

/* ─── Select ────────────────────────────────────────────────────────────────── */
export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  children: ReactNode;
}
export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { className, children, ...rest },
  ref
) {
  return (
    <select ref={ref} className={cx("ui-select", className)} {...rest}>
      {children}
    </select>
  );
});

/* ─── Checkbox (label-wrapped) ──────────────────────────────────────────────── */
export interface CheckboxProps extends InputHTMLAttributes<HTMLInputElement> {
  label: ReactNode;
}
export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { label, className, ...rest },
  ref
) {
  return (
    <label className={cx("ui-check", className)}>
      <input ref={ref} type="checkbox" {...rest} />
      <span>{label}</span>
    </label>
  );
});

/* ─── Toggle switch ─────────────────────────────────────────────────────────── */
export interface ToggleProps extends InputHTMLAttributes<HTMLInputElement> {
  /** Optional label rendered to the right of the switch. */
  label?: ReactNode;
}
export const Toggle = forwardRef<HTMLInputElement, ToggleProps>(function Toggle(
  { label, className, ...rest },
  ref
) {
  return (
    <label className={cx("ui-toggle", className)}>
      <input ref={ref} type="checkbox" role="switch" {...rest} />
      <span className="ui-toggle__track" aria-hidden />
      {label && <span>{label}</span>}
    </label>
  );
});

/**
 * Alias so screen workers can import the semantic name from the DELIVER spec.
 * `FormField` === `Field` (label + control + hint/error wrapper).
 */
export { Field as FormField };
