// SCREEN 2 — Dashboard route-level loading fallback (shown while ./page.tsx awaits
// its live metrics). Per the DNA we prefer a section spinner over a full-page skeleton.
import { PageHeader, Spinner } from "@/components/ui";
import styles from "./dashboard.module.css";

export default function DashboardLoading() {
  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle="A live overview of your audience, campaigns, and engagement."
      />
      <div className={styles.loadingWrap}>
        <Spinner size="md" />
        <span>Loading your latest metrics…</span>
      </div>
    </>
  );
}
