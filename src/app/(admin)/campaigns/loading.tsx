// Segment loading UI for the campaigns index (Next App Router).
import { PageHeader, Spinner } from "@/components/ui";

export default function Loading() {
  return (
    <>
      <PageHeader title="Campaigns" subtitle="Compose, schedule, and send email to your lists." />
      <div style={{ display: "flex", justifyContent: "center", padding: "var(--space-12)" }}>
        <Spinner size="lg" label="Loading campaigns" />
      </div>
    </>
  );
}
