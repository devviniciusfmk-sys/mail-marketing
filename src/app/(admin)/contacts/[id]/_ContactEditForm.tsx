"use client";

import { useRef } from "react";
import { useFormState } from "react-dom";
import { Card, FormField, Input, Select, useToast } from "@/components/ui";
import { ContactSubmitButton } from "../_ContactSubmitButton";
import { updateContact } from "../actions";
import type { UpdateContactState } from "../actions";
import type { ContactStatus } from "@/lib/enums";

interface Props {
  contact: {
    id: string;
    email: string;
    name: string | null;
    status: ContactStatus;
    attributes: unknown;
  };
}

const INITIAL: UpdateContactState = { ok: false, error: "" };

export function ContactEditForm({ contact }: Props) {
  const toast = useToast();
  const formRef = useRef<HTMLFormElement>(null);

  const boundAction = updateContact.bind(null, contact.id);

  const [state, action] = useFormState(
    async (prev: UpdateContactState, formData: FormData) => {
      const res = await boundAction(prev, formData);
      if (res.ok) toast.success("Saved", "Contact updated.");
      return res;
    },
    INITIAL
  );

  const fields = (!state.ok && state.fields) ? state.fields : {};
  const attrsStr =
    contact.attributes && typeof contact.attributes === "object"
      ? JSON.stringify(contact.attributes)
      : "{}";

  return (
    <Card title="Edit contact">
      <form ref={formRef} action={action}>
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
              defaultValue={contact.email}
              invalid={!!fields.email}
              required
            />
          </FormField>

          <FormField label="Name" htmlFor="name" error={fields.name}>
            <Input
              id="name"
              name="name"
              type="text"
              defaultValue={contact.name ?? ""}
              placeholder="Full name"
              invalid={!!fields.name}
            />
          </FormField>

          <FormField label="Status" htmlFor="status" error={fields.status}>
            <Select id="status" name="status" defaultValue={contact.status}>
              <option value="enabled">Enabled</option>
              <option value="unconfirmed">Unconfirmed</option>
              <option value="unsubscribed">Unsubscribed</option>
              <option value="bounced">Bounced</option>
            </Select>
          </FormField>

          <FormField
            label="Attributes (JSON)"
            htmlFor="attributes"
            hint='Arbitrary merge fields, e.g. {"city":"NYC"}'
            error={fields.attributes}
          >
            <Input
              id="attributes"
              name="attributes"
              type="text"
              defaultValue={attrsStr}
              invalid={!!fields.attributes}
            />
          </FormField>

          {!state.ok && state.error && (
            <p role="alert" style={{ color: "var(--color-danger-fg)", fontSize: "var(--text-sm)" }}>
              {state.error}
            </p>
          )}

          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <ContactSubmitButton>Save changes</ContactSubmitButton>
          </div>
        </div>
      </form>
    </Card>
  );
}
