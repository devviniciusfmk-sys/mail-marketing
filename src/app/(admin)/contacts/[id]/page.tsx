// SCREEN 4 — Contact detail (profile, attributes, memberships, event history). CRUD.
import { notFound } from "next/navigation";
import Link from "next/link";
import { PageHeader, Card, StatusPill, Badge } from "@/components/ui";
import { getContact } from "../actions";
import { ContactEditForm } from "./_ContactEditForm";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function ContactDetailPage({ params: pendingParams }: Props) {
  const params = await pendingParams;
  const result = await getContact(params.id);
  if (!result.ok) notFound();

  const contact = result.data;

  return (
    <>
      <PageHeader
        title={contact.name ?? contact.email}
        subtitle={contact.name ? contact.email : undefined}
        actions={
          <Link href="/contacts" className="ui-btn ui-btn--secondary">
            ← Back to contacts
          </Link>
        }
      />

      <div style={{ display: "grid", gridTemplateColumns: "1fr 360px", gap: "var(--space-6)", alignItems: "start" }}>
        {/* Left: edit form */}
        <ContactEditForm contact={{
          id: contact.id,
          email: contact.email,
          name: contact.name,
          status: contact.status as import("@/lib/enums").ContactStatus,
          attributes: contact.attributes,
        }} />

        {/* Right: memberships + events */}
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-5)" }}>
          {/* List memberships */}
          <Card title="List memberships">
            {contact.memberships.length === 0 ? (
              <p style={{ color: "var(--color-text-muted)", fontSize: "var(--text-sm)" }}>
                Not a member of any list.
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
                {contact.memberships.map((m) => (
                  <div
                    key={m.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "var(--space-2) 0",
                      borderBottom: "1px solid var(--color-border)",
                    }}
                  >
                    <Link
                      href={`/lists/${m.listId}`}
                      style={{ color: "var(--color-link)", fontSize: "var(--text-sm)", fontWeight: 500 }}
                    >
                      {m.list.name}
                    </Link>
                    <StatusPill status={m.status as import("@/lib/enums").ListMemberStatus} dotless />
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Recent events */}
          <Card title="Recent activity">
            {contact.events.length === 0 ? (
              <p style={{ color: "var(--color-text-muted)", fontSize: "var(--text-sm)" }}>
                No activity recorded yet.
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
                {contact.events.slice(0, 20).map((ev) => (
                  <div
                    key={ev.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "var(--space-1) 0",
                      borderBottom: "1px solid var(--color-border)",
                    }}
                  >
                    <Badge tone={ev.type === "click" ? "info" : "success"} dot={false}>
                      {ev.type}
                    </Badge>
                    <span style={{ fontSize: "var(--text-xs)", color: "var(--color-text-secondary)" }}>
                      {new Date(ev.occurredAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
