// Admin shell (sidebar + top bar) wrapping every authenticated screen.
// Owned by the design-system/app-shell worker. Screen workers add page.tsx into
// the (admin) routes and consume the shared UI kit from src/components/ui.
//
// Auth: requireAdmin() (from the backend auth module) redirects unauthenticated
// visitors to /login before any screen renders.
import type { ReactNode } from "react";
import { requireAdmin } from "@/lib/auth";
import { AdminShell } from "@/components/ui/AdminShell";
import { ToastProvider } from "@/components/ui/Toast";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await requireAdmin();
  const displayName = user.name?.trim() || user.email;

  return (
    <ToastProvider>
      <AdminShell userName={displayName}>{children}</AdminShell>
    </ToastProvider>
  );
}
