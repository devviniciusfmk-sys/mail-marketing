"use client";

import { useFormState } from "react-dom";
import Link from "next/link";
import { Card, FormField, Input, Select } from "@/components/ui";
import { ContactSubmitButton } from "../_ContactSubmitButton";
import { createContact } from "../actions";
import type { CreateContactState } from "../actions";

const INITIAL: CreateContactState = { ok: false, error: "" };

interface Props {
  lists: { id: string; name: string }[];
}

export function NewContactForm({ lists }: Props) {
  const [state, action] = useFormState(createContact, INITIAL);
  const fields = (!state.ok && state.fields) ? state.fields : {};

  return (
    <div style={{ maxWidth: 600 }}>
      <Card>
        <form action={action}>
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-5)" }}>
            <FormField
              label="Email address"
              htmlFor="email"
              required
              error={fields.email}
            >
              <Input
                id="email"
                name="email"
                type="email"
                placeholder="contact@example.com"
                autoComplete="off"
                invalid={!!fields.email}
                required
              />
            </FormField>

            <FormField label="Name" htmlFor="name" error={fields.name}>
              <Input
                id="name"
                name="name"
                type="text"
                placeholder="Full name (optional)"
                invalid={!!fields.name}
              />
            </FormField>

            <FormField label="Status" htmlFor="status" error={fields.status}>
              <Select id="status" name="status" defaultValue="enabled">
                <option value="enabled">Enabled</option>
                <option value="unconfirmed">Unconfirmed</option>
                <option value="unsubscribed">Unsubscribed</option>
                <option value="bounced">Bounced</option>
              </Select>
            </FormField>

            {lists.length > 0 && (
              <FormField
                label="Add to list"
                htmlFor="listIds"
                hint="Hold Ctrl / Cmd to select multiple lists."
              >
                <Select id="listIds" name="listIds" multiple size={Math.min(5, lists.length)}>
                  {lists.map((l) => (
                    <option key={l.id} value={l.id}>{l.name}</option>
                  ))}
                </Select>
              </FormField>
            )}

            <FormField
              label="Attributes (JSON)"
              htmlFor="attributes"
              hint='Optional extra fields, e.g. {"city":"NYC","plan":"pro"}'
              error={fields.attributes}
            >
              <Input
                id="attributes"
                name="attributes"
                type="text"
                placeholder="{}"
                invalid={!!fields.attributes}
              />
            </FormField>

            {!state.ok && state.error && (
              <p role="alert" style={{ color: "var(--color-danger-fg)", fontSize: "var(--text-sm)" }}>
                {state.error}
              </p>
            )}

            <div style={{ display: "flex", gap: "var(--space-3)", justifyContent: "flex-end" }}>
              <Link href="/contacts" className="ui-btn ui-btn--secondary">Cancel</Link>
              <ContactSubmitButton>Create contact</ContactSubmitButton>
            </div>
          </div>
        </form>
      </Card>
    </div>
  );
}
