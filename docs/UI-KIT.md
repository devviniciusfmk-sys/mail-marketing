# UI-KIT — shared component reference

The shared design system for the admin dashboard. **Screen workers consume these
exact names; do not restyle, fork, or add token values.** Every component is built
on the locked tokens in `docs/tokens.css` (via `src/components/ui/components.css`,
imported once from `src/app/globals.css`).

- **Import path:** `import { Button, Table, PageHeader } from "@/components/ui";`
  (a barrel re-exports everything — you may also import per-file).
- **Base:** Inter, 14px (`--text-sm`) body. Off-white page ground `#FAFAF8`.
- **Client vs server:** `Modal`, `Toast`/`useToast`, `Sidebar` are client components
  (`"use client"`). Everything else is server-safe (render from RSC or client).
- **Status colors** are driven by the token layer — never hardcode a hex.

The admin layout (`src/app/(admin)/layout.tsx`) already renders the shell
(`Sidebar` + `Topbar` + `<main class="shell__main">`) and wraps children in
`<ToastProvider>`. **Screen `page.tsx` files render only their page content** — do
not re-add the shell or provider. Use `<PageHeader>` as the first element.

---

## Actions

### `Button`
```tsx
<Button variant="primary" size="md" block={false} {...buttonProps} />
```
| Prop | Type | Default | Notes |
|---|---|---|---|
| `variant` | `"primary" \| "brand" \| "secondary" \| "ghost" \| "danger"` | `"primary"` | `primary` = warm-dark near-black. `brand` = **Freddie yellow** (reserve for the single delight CTA). `secondary` = bordered. `ghost` = teal text link-button. `danger` = red. |
| `size` | `"sm" \| "md" \| "lg"` | `"md"` | 32 / 40 / 48px heights. |
| `block` | `boolean` | `false` | Full-width. |
| …rest | `ButtonHTMLAttributes` | | `onClick`, `type`, `disabled`, etc. `type` defaults to `"button"`. Forwards `ref`. |

> Primary CTA per the DNA is the near-black `primary`. Yellow `brand` is for a
> single high-delight action (e.g. "Create campaign"), used sparingly.

### `IconButton` (from `./Table`, also re-exported)
```tsx
<IconButton label="Edit contact" tone="default" onClick={...}>✏️</IconButton>
```
`label` (required, a11y name) · `tone`: `"default" | "danger"`. 32×32 square. Use in
`RowActions` and toolbars.

---

## Forms

### `FormField` (alias of `Field`) — label + control + hint/error wrapper
```tsx
<FormField label="Email" htmlFor="email" required hint="We never share it." error={errors.email}>
  <Input id="email" name="email" invalid={!!errors.email} />
</FormField>
```
`label?` · `htmlFor?` · `required?` (adds `*`) · `hint?` · `error?` (takes
precedence over hint, renders red) · `children` (the control) · `className?`.

### `Input`, `Textarea`, `Select`
```tsx
<Input type="email" placeholder="you@example.com" invalid={false} />
<Textarea rows={6} invalid={false} />
<Select defaultValue="html"><option value="html">HTML</option></Select>
```
All extend their native element props and forward `ref`. `Input`/`Textarea` accept
`invalid?: boolean` (sets `aria-invalid` + red border). `Select` has a custom chevron.

### `Checkbox` — label-wrapped checkbox
```tsx
<Checkbox label="Track opens" name="trackOpens" defaultChecked />
```
`label` (required) + native `input` props, forwards `ref`.

### `Toggle` — switch
```tsx
<Toggle label="Active" checked={on} onChange={e => setOn(e.target.checked)} />
```
`label?` + native `input` props (`role="switch"`), forwards `ref`. Track turns teal
when checked.

---

## Data display

### `Table` + helpers
```tsx
<Table>
  <thead>
    <tr>
      <SortableTh active direction="asc" onSort={() => toggleSort("name")}>Name</SortableTh>
      <th>Status</th>
      <th className="ui-td--actions">Actions</th>
    </tr>
  </thead>
  <tbody>
    <tr aria-selected={selected}>
      <td>Ada</td>
      <td><StatusPill status="enabled" /></td>
      <td className="ui-td--actions">
        <RowActions>
          <IconButton label="Edit" onClick={...}>✏️</IconButton>
          <IconButton label="Delete" tone="danger" onClick={...}>🗑️</IconButton>
        </RowActions>
      </td>
    </tr>
  </tbody>
</Table>
```
- `Table` wraps `<table class="ui-table">` in a horizontal-scroll container.
- Compose with plain `thead/tbody/tr/th/td`. Styling covers header bg, row borders,
  hover, and `aria-selected` row highlight (yellow tint + left border).
- Numeric cells: add `className="ui-table__num"` (right-aligned, tabular figures).
- **`SortableTh`** — props: `active?`, `direction?: "asc"|"desc"`, `onSort?()`.
  Parent owns sort state; the header reports `aria-sort` and a caret.
- **`RowActions`** — right-aligned action container; children appear on row hover /
  focus-within. Put it inside a `<td className="ui-td--actions">`.

### `Pagination`
```tsx
<Pagination page={page} pageCount={12} onPageChange={setPage} info="1–20 of 340" />
```
Controlled. `page` (1-based) · `pageCount` · `onPageChange(p)` · `info?` (left
summary) · `siblingWindow?` (default 5). Renders nothing when `pageCount<=1` and no
`info`.

### `Card`
```tsx
<Card title="SMTP status" actions={<Button size="sm">Edit</Button>}>…</Card>
```
`title?` · `actions?` (header right) · `children` · plus `div` attrs (`title`
omitted). Header only renders when `title` or `actions` given.

### `StatTile` + `StatGrid`
```tsx
<StatGrid>
  <StatTile label="Subscribers" value="12,345" delta="+4.1%" direction="up" />
</StatGrid>
```
`StatTile`: `label` · `value` · `delta?` · `direction?: "up"|"down"` (green/red).
Wrap tiles in `StatGrid` for a responsive auto-fit grid.

### `StatusPill` — enum-driven status chip
```tsx
<StatusPill status="sending" />       // campaign
<StatusPill status="bounced" dotless />  // contact
```
`status: StatusValue` — accepts any value from `CampaignStatus | ContactStatus |
CampaignSendStatus | ListMemberStatus | "archived"` (from `@/lib/enums`). Color pair
comes from `--status-*` tokens. `dotless?` hides the leading dot. **Use this for all
status enums; do not build ad-hoc pills.**

Covered values: campaign `draft·scheduled·sending·sent·paused·failed·archived`;
send `queued·sending·sent·failed·skipped`; contact `enabled·unconfirmed·
unsubscribed·bounced`; list-member `unconfirmed·confirmed·unsubscribed`.

### `Badge` — generic (non-status) tag
```tsx
<Badge tone="brand">Default</Badge>
<Badge tone="neutral" count dot={false}>128</Badge>
```
`tone: "neutral"|"success"|"warning"|"danger"|"info"|"brand"` · `dot?` (default
true) · `count?` (numeric styling: no uppercase, tabular). For status enums use
`StatusPill`, not `Badge`.

---

## Overlays & feedback

### `Modal` (client)
```tsx
"use client";
const [open, setOpen] = useState(false);
<Modal open={open} onClose={() => setOpen(false)} title="Delete list?" size="sm"
  footer={<>
    <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
    <Button variant="danger" onClick={confirm}>Delete</Button>
  </>}>
  This permanently deletes the list. This cannot be undone.
</Modal>
```
`open` · `onClose()` · `title?` · `size?: "sm"|"md"|"lg"|"xl"` (360/480/640/800) ·
`children` · `footer?` (flex row-reverse, primary right). Closes on Escape + overlay
click, locks body scroll. **Never uses `window.confirm/alert`** — always render a
`<Modal>` for confirmations.

### `Toast` — `ToastProvider` + `useToast()` (client)
The provider is already mounted in the admin layout. In any client component:
```tsx
"use client";
const toast = useToast();
toast.success("Saved", "Contact updated.");
toast.error("Failed to send");
toast.toast({ title: "Scheduled", tone: "info", duration: 6000 });
```
API: `toast(opts)` · `success/error/info/warning(title, description?)` ·
`dismiss(id)`. `ToastOptions`: `title?` · `description?` · `tone?:
"info"|"success"|"warning"|"error"` · `duration?` (ms, default 4000; `0` = sticky).
Bottom-right viewport, `aria-live="polite"`.

### `Spinner`
```tsx
<Spinner size="md" />
<Button variant="primary" disabled><Spinner size="sm" inverse /> Sending…</Button>
```
`size?: "sm"|"md"|"lg"` · `inverse?` (light on dark surfaces) · `label?` (default
"Loading"). Prefer section/inline spinners over full-page skeletons.

---

## Navigation & layout

### `Tabs` (client-friendly, controlled)
```tsx
const [tab, setTab] = useState("html");
<Tabs value={tab} onChange={setTab} items={[
  { id: "html", label: "HTML" },
  { id: "text", label: "Plain text" },
]} />
{tab === "html" ? <HtmlEditor/> : <TextEditor/>}
```
`items: {id, label}[]` · `value` · `onChange(id)`. Renders an ARIA tablist; parent
renders the active panel.

### `PageHeader`
```tsx
<PageHeader title="Campaigns" subtitle="Compose, schedule, and send."
  actions={<Button variant="brand">New campaign</Button>} />
```
`title` · `subtitle?` · `actions?` (right-aligned). **First element of every admin
screen.**

### `EmptyState`
```tsx
<EmptyState icon="✉️" title="No campaigns yet"
  description="Start by creating one — you can schedule or send right away."
  action={<Button variant="brand">New campaign</Button>} />
```
`icon?` (emoji/node, default 📭) · `title` · `description?` · `action?`. Keep copy
warm and non-judgmental (never "No data found").

---

## App shell (owned by this worker — screens don't render these)

`src/app/(admin)/layout.tsx` renders:
- **`Sidebar`** — persistent grouped nav (client; active link via `usePathname`).
  Nav is hardcoded in `NAV_GROUPS` (exported from `./Sidebar`).
- **`Topbar`** — `userName` + logout link. Props: `userName` · `avatarInitial?` ·
  `logoutHref?` (default `/api/auth/logout`) · `left?`.

### Hardcoded nav → routes (from CONTRACT-SUMMARY §6)
| Group | Label | Route |
|---|---|---|
| — | Dashboard | `/dashboard` |
| Audience | Contacts | `/contacts` |
| Audience | Import CSV | `/contacts/import` |
| Audience | Lists | `/lists` |
| Content | Templates | `/templates` |
| Content | Campaigns | `/campaigns` |
| Settings | SMTP | `/settings/smtp` |
| Settings | Users | `/settings/users` |

**Detail / editor routes are reached contextually (from their list screen or a
row action), not from the sidebar:** `/contacts/[id]`, `/lists/[id]`,
`/templates/new`, `/templates/[id]/edit`, `/campaigns/new`, `/campaigns/[id]/edit`,
`/campaigns/[id]/send`, `/campaigns/[id]/report`. `/login` lives outside the admin
shell (in `(auth)`), so it is not a sidebar entry.

---

## Utility classes (for bespoke layout — still token-only)
- `ui-table__num` — right-aligned numeric cell.
- `ui-td--actions` — right-aligned actions cell.
- `ui-stat-grid` — responsive stat tile grid (or use `<StatGrid>`).
- `ui-page-header__actions` — flex gap container for header buttons.

Do not invent new hardcoded colors/spacing — reference `var(--token)` from
`docs/tokens.css` if you must write one-off CSS.
