// SCREEN 1 — Login (public form; starts admin session).
// Server-action form -> login() from auth lib -> redirect. No client JS needed.
import { redirect } from "next/navigation";
import { getSessionUser, login } from "@/lib/auth";
import { Field, Input, Button } from "@/components/ui";

export const dynamic = "force-dynamic";

async function loginAction(formData: FormData): Promise<void> {
  "use server";
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");
  const result = await login(email, password);
  if (!result.ok) {
    redirect(`/login?error=${encodeURIComponent(result.error)}`);
  }
  redirect("/dashboard");
}

export default async function LoginPage({
  searchParams: pendingSearchParams,
}: {
  searchParams?: Promise<{ error?: string }>;
}) {
  const searchParams = await pendingSearchParams;
  if (await getSessionUser()) redirect("/dashboard");

  const error = searchParams?.error;

  return (
    <main
      data-screen="login"
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "var(--color-bg, #FAFAF8)",
        padding: "var(--space-6, 24px)",
      }}
    >
      <div style={{ width: "100%", maxWidth: 400 }}>
        {/* Brand mark */}
        <div style={{ textAlign: "center", marginBottom: "var(--space-8, 32px)" }}>
          <span
            style={{
              display: "inline-block",
              background: "var(--color-brand, #FFE01B)",
              color: "var(--color-brand-fg, #241C15)",
              fontWeight: 700,
              fontSize: "var(--text-lg, 1.25rem)",
              padding: "6px 18px",
              borderRadius: "var(--radius-md, 4px)",
              letterSpacing: "-0.01em",
            }}
          >
            MailMarketing
          </span>
        </div>

        {/* Card */}
        <div className="ui-card" style={{ padding: "var(--space-8, 32px)" }}>
          <h1
            style={{
              fontSize: "var(--text-xl, 1.5rem)",
              fontWeight: 700,
              color: "var(--color-text-primary, #241C15)",
              margin: 0,
              marginBottom: "var(--space-2, 8px)",
            }}
          >
            Sign in
          </h1>
          <p
            style={{
              fontSize: "var(--text-sm, 0.875rem)",
              color: "var(--color-text-secondary, #595959)",
              margin: 0,
              marginBottom: "var(--space-6, 24px)",
            }}
          >
            Enter your admin credentials to continue.
          </p>

          {error ? (
            <div
              role="alert"
              style={{
                background: "var(--color-danger-bg, #FDECEA)",
                color: "var(--color-danger-fg, #9A1A14)",
                border: "1px solid var(--color-danger, #D63B2F)",
                borderRadius: "var(--radius-md, 4px)",
                padding: "var(--space-3, 12px) var(--space-4, 16px)",
                fontSize: "var(--text-sm, 0.875rem)",
                marginBottom: "var(--space-5, 20px)",
              }}
            >
              {error}
            </div>
          ) : null}

          <form action={loginAction} style={{ display: "grid", gap: "var(--space-5, 20px)" }}>
            <Field label="Email address" htmlFor="login-email" required>
              <Input
                id="login-email"
                name="email"
                type="email"
                autoComplete="username"
                required
                placeholder="admin@example.com"
              />
            </Field>

            <Field label="Password" htmlFor="login-password" required>
              <Input
                id="login-password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                placeholder="••••••••"
              />
            </Field>

            <Button type="submit" variant="primary" block>
              Sign in
            </Button>
          </form>
        </div>
      </div>
    </main>
  );
}
