"use client";

import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { Input, Select, Button } from "@/components/ui";

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "enabled", label: "Enabled" },
  { value: "unconfirmed", label: "Unconfirmed" },
  { value: "unsubscribed", label: "Unsubscribed" },
  { value: "bounced", label: "Bounced" },
];

export function ContactsFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [, startTransition] = useTransition();

  const search = params.get("search") ?? "";
  const status = params.get("status") ?? "";

  function push(overrides: Record<string, string>) {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(overrides)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    // reset page on filter change
    if (!("page" in overrides)) next.delete("page");
    startTransition(() => router.push(`${pathname}?${next.toString()}`));
  }

  return (
    <div style={{ display: "flex", gap: "var(--space-3)", alignItems: "center", flexWrap: "wrap" }}>
      <Input
        type="search"
        placeholder="Search by name or email…"
        defaultValue={search}
        style={{ minWidth: 220, maxWidth: 320 }}
        onChange={(e) => {
          const v = e.target.value;
          clearTimeout((window as unknown as { _searchTimer?: ReturnType<typeof setTimeout> })._searchTimer);
          (window as unknown as { _searchTimer?: ReturnType<typeof setTimeout> })._searchTimer = setTimeout(() => push({ search: v }), 350);
        }}
      />
      <Select
        value={status}
        onChange={(e) => push({ status: e.target.value })}
        style={{ width: 160 }}
      >
        {STATUS_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </Select>
      {(search || status) && (
        <Button variant="ghost" size="sm" onClick={() => push({ search: "", status: "" })}>
          Clear
        </Button>
      )}
    </div>
  );
}
