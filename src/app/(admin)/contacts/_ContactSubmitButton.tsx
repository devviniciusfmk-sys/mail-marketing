"use client";

import { useFormStatus } from "react-dom";
import { Button, Spinner } from "@/components/ui";

export function ContactSubmitButton({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="primary" disabled={pending}>
      {pending ? <><Spinner size="sm" inverse /> Saving…</> : children}
    </Button>
  );
}
