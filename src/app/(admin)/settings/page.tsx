// Settings hub — redirects to the SMTP settings screen.
// The canonical SMTP form lives at /settings/smtp (settings/smtp/page.tsx).
import { redirect } from "next/navigation";

export default function SettingsPage() {
  redirect("/settings/smtp");
}
