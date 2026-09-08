// SCREEN 16 — Public unsubscribe page (token-authed, no login). CRUD (public).
// Landing from {{unsubscribe_url}}; confirm -> write unsubscribes + flip status.
// [token] = contacts.unsubscribe_token. Global scope (safest for compliance).
import { redirect } from "next/navigation";
import { applyUnsubscribe, getContactByUnsubToken } from "@/lib/unsubscribe";
import { Button } from "@/components/ui";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Unsubscribe",
  robots: "noindex, nofollow",
};

async function unsubscribeAction(formData: FormData): Promise<void> {
  "use server";
  const token = String(formData.get("token") ?? "");
  await applyUnsubscribe({ token, scope: "global", reason: "user requested" });
  redirect(`/unsubscribe/${encodeURIComponent(token)}?done=1`);
}

function BrandMark() {
  return (
    <div className={styles.brand}>
      <span className={styles.brandMark}>
        <span className={styles.brandDot} aria-hidden="true" />
        Mail Marketing
      </span>
    </div>
  );
}

export default async function UnsubscribePage({
  params: pendingParams,
  searchParams: pendingSearchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams?: Promise<{ done?: string }>;
}) {
  const params = await pendingParams;
  const searchParams = await pendingSearchParams;
  const contact = await getContactByUnsubToken(params.token);

  // — State: invalid token —
  if (!contact) {
    return (
      <main className={styles.root} data-screen="unsubscribe">
        <BrandMark />
        <div className={styles.card}>
          <div className={`${styles.iconWrap} ${styles["iconWrap--error"]}`} aria-hidden="true">
            ✕
          </div>
          <h1 className={styles.title}>Invalid link</h1>
          <p className={styles.description}>
            This unsubscribe link is invalid or has already been used. If you
            need help, please contact the sender directly.
          </p>
        </div>
        <footer className={styles.footer}>
          Your privacy matters. We never spam.
        </footer>
      </main>
    );
  }

  const alreadyDone =
    contact.status === "unsubscribed" || searchParams?.done === "1";

  // — State: confirmed / already unsubscribed —
  if (alreadyDone) {
    return (
      <main className={styles.root} data-screen="unsubscribe">
        <BrandMark />
        <div className={styles.card}>
          <div
            className={`${styles.iconWrap} ${styles["iconWrap--success"]}`}
            aria-hidden="true"
          >
            ✓
          </div>
          <h1 className={styles.title}>You&apos;re unsubscribed</h1>
          <p className={styles.description}>
            <span className={styles.email}>{contact.email}</span> will no
            longer receive emails from us.
          </p>
          <p className={styles.successText}>
            This action is permanent. If you change your mind, contact the
            sender to re-subscribe.
          </p>
        </div>
        <footer className={styles.footer}>
          Your privacy matters. We never spam.
        </footer>
      </main>
    );
  }

  // — State: pending confirmation —
  return (
    <main className={styles.root} data-screen="unsubscribe">
      <BrandMark />
      <div className={styles.card}>
        <div
          className={`${styles.iconWrap} ${styles["iconWrap--pending"]}`}
          aria-hidden="true"
        >
          ✉
        </div>
        <h1 className={styles.title}>Unsubscribe</h1>
        <p className={styles.description}>
          You&apos;re about to stop receiving emails at{" "}
          <span className={styles.email}>{contact.email}</span>. This will
          remove you from all mailing lists.
        </p>
        <form action={unsubscribeAction} className={styles.form}>
          <input type="hidden" name="token" value={params.token} />
          <Button type="submit" variant="primary" block>
            Yes, unsubscribe me
          </Button>
        </form>
      </div>
      <footer className={styles.footer}>
        Your privacy matters. We never spam.
      </footer>
    </main>
  );
}
