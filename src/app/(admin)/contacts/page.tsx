// SCREEN 3 — Contacts list (searchable/filterable table). CRUD.
import { Suspense } from "react";
import Link from "next/link";
import { PageHeader, EmptyState, Spinner } from "@/components/ui";
import { listContacts } from "./actions";
import { ContactsFilters } from "./_components/ContactsFilters";
import { ContactsTableClient } from "./_components/ContactsTableClient";

interface Props {
  searchParams: Promise<{
    search?: string;
    status?: string;
    listId?: string;
    page?: string;
    pageSize?: string;
    sort?: string;
    dir?: string;
  }>;
}

export default async function ContactsPage({ searchParams: pendingSearchParams }: Props) {
  const searchParams = await pendingSearchParams;
  const page = Math.max(1, Number(searchParams.page) || 1);
  const pageSize = Math.min(100, Math.max(10, Number(searchParams.pageSize) || 50));

  const result = await listContacts({
    search: searchParams.search,
    status: searchParams.status,
    listId: searchParams.listId,
    page,
    pageSize,
  });

  const { items, total } = result.ok ? result.data : { items: [], total: 0 };

  const hasFilters = !!(searchParams.search || searchParams.status);

  return (
    <>
      <PageHeader
        title="Contacts"
        subtitle="Manage your subscriber list."
        actions={
          <div style={{ display: "flex", gap: "var(--space-3)" }}>
            <Link href="/contacts/import" className="ui-btn ui-btn--secondary">Import CSV</Link>
            <Link href="/contacts/new" className="ui-btn ui-btn--primary">New contact</Link>
          </div>
        }
      />

      <div style={{ marginBottom: "var(--space-4)" }}>
        <Suspense fallback={null}>
          <ContactsFilters />
        </Suspense>
      </div>

      {!result.ok ? (
        <div style={{ color: "var(--color-danger-fg)", padding: "var(--space-4)" }}>
          Failed to load contacts. Please refresh the page.
        </div>
      ) : items.length === 0 && !hasFilters ? (
        <EmptyState
          icon="👤"
          title="No contacts yet"
          description="Import a CSV file or add contacts one by one to build your audience."
          action={
            <div style={{ display: "flex", gap: "var(--space-3)" }}>
              <Link href="/contacts/import" className="ui-btn ui-btn--secondary">Import CSV</Link>
              <Link href="/contacts/new" className="ui-btn ui-btn--primary">New contact</Link>
            </div>
          }
        />
      ) : (
        <Suspense fallback={<Spinner size="md" />}>
          <ContactsTableClient
            items={items as Parameters<typeof ContactsTableClient>[0]["items"]}
            total={total}
            page={page}
            pageSize={pageSize}
          />
        </Suspense>
      )}
    </>
  );
}
