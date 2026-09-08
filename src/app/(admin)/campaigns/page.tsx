// SCREEN 10 — Campaigns list (table with status + headline stats). CRUD.
// Server component: fetches campaigns via queries.ts and hands serialized rows to
// the client <CampaignsTable> island. Auth gate from (admin)/layout.tsx.
import Link from "next/link";
import { PageHeader, Button, EmptyState } from "@/components/ui";
import { CampaignsTable } from "./_components/CampaignsTable";
import { listCampaigns } from "./queries";

export const dynamic = "force-dynamic";

export default async function CampaignsPage() {
  const rows = await listCampaigns();

  return (
    <>
      <PageHeader
        title="Campaigns"
        subtitle="Compose, schedule, and send email to your lists."
        actions={
          <Link href="/campaigns/new">
            <Button variant="brand">New campaign</Button>
          </Link>
        }
      />

      {rows.length === 0 ? (
        <EmptyState
          icon="✉️"
          title="No campaigns yet"
          description="Start by creating one — pick a template and target lists, then schedule or send right away."
          action={
            <Link href="/campaigns/new">
              <Button variant="brand">New campaign</Button>
            </Link>
          }
        />
      ) : (
        <CampaignsTable campaigns={rows} />
      )}
    </>
  );
}
