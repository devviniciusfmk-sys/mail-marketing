// Shared UI kit barrel. Screen workers import from "@/components/ui".
// All components consume design tokens from docs/tokens.css via the class styles
// in components.css (imported once from globals.css). Never redefine token values.

export { Button } from "./Button";
export type { ButtonProps } from "./Button";

export {
  Field,
  FormField,
  Input,
  Textarea,
  Select,
  Checkbox,
  Toggle,
} from "./Form";
export type {
  FieldProps,
  InputProps,
  TextareaProps,
  SelectProps,
  CheckboxProps,
  ToggleProps,
} from "./Form";

export { Table, SortableTh, RowActions, IconButton } from "./Table";
export type {
  TableProps,
  SortableThProps,
  IconButtonProps,
  SortDirection,
} from "./Table";

export { Card } from "./Card";
export type { CardProps } from "./Card";

export { StatTile, StatGrid } from "./StatTile";
export type { StatTileProps } from "./StatTile";

export { StatusPill } from "./StatusPill";
export type { StatusPillProps, StatusValue } from "./StatusPill";

export { Badge } from "./Badge";
export type { BadgeProps, BadgeTone } from "./Badge";

export { Modal } from "./Modal";
export type { ModalProps } from "./Modal";

export { Tabs } from "./Tabs";
export type { TabsProps, TabItem } from "./Tabs";

export { PageHeader } from "./PageHeader";
export type { PageHeaderProps } from "./PageHeader";

export { EmptyState } from "./EmptyState";
export type { EmptyStateProps } from "./EmptyState";

export { Pagination } from "./Pagination";
export type { PaginationProps } from "./Pagination";

export { Spinner } from "./Spinner";
export type { SpinnerProps } from "./Spinner";

export { ToastProvider, useToast } from "./Toast";
export type { ToastOptions, ToastTone } from "./Toast";

// App shell (used by the admin layout; screens don't normally import these).
export { Sidebar, NAV_GROUPS } from "./Sidebar";
export type { NavGroup, NavLink } from "./Sidebar";
export { Topbar } from "./Topbar";
export type { TopbarProps } from "./Topbar";
