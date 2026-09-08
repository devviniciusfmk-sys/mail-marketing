# Design DNA — Email Marketing Dashboard

**Anchor:** Mailchimp (primary) · Listmonk OSS (lightweight counterpoint)
**Surface:** Next.js admin panel (contacts · lists · templates · campaigns · reports · SMTP)
**Confidence model:** `observed` = documented/public design system evidence · `inferred` = reconstructed from screenshots + community analysis

---

## 1. Visual Theme & Atmosphere

**Feels like:** A confident, friendly SaaS tool that never overwhelms. Information density is moderate-to-high (data tables, stat tiles), but the palette keeps visual weight light. The brand's signature warm-yellow accent appears sparingly — on CTAs, highlights, and loading states — while the bulk of the UI sits on near-white surfaces with clean dark text. The overall mood is "competent and approachable", not "developer-spartan" (contrast: Listmonk) and not "flashy enterprise" (contrast: Salesforce Marketing Cloud).

**Key Characteristics:**
- Warm neutral base (off-white, not cold gray)
- Dark warm-brown text (`#241C15`) instead of pure black — softer on long sessions
- Primary actions use a nearly-black button, brand yellow reserved for moments of delight
- Teal (`#007C89`) as the link/interactive-secondary color — email-world trustworthy
- Consistent 4 px spatial grid; comfortable breathing room at 24–32 px gutter
- Rounded but not pill-shaped: 4 px radius on inputs/buttons, 8 px on cards
- Elevation via subtle box-shadow, not heavy drop shadows
- Status badges use semantic color pairs (bg + fg), always readable at AA contrast
- Motion: functional micro-interactions only (200 ms ease-out); no decorative animation
- Typography: clean geometric sans with generous line-height for readability

---

## 2. Color

### Role Palette (confidence: observed/inferred from Mailchimp brand docs)

| Role | CSS Var | Hex | Notes |
|---|---|---|---|
| **bg** | `--color-bg` | `#FAFAF8` | Warm off-white page background (inferred) |
| **surface** | `--color-surface` | `#FFFFFF` | Card / panel surface |
| **surface-raised** | `--color-surface-raised` | `#F5F5F0` | Sidebar, hover rows, secondary panels (inferred) |
| **border** | `--color-border` | `#DEDEDE` | Default dividers, input borders (observed) |
| **border-strong** | `--color-border-strong` | `#BDBDBD` | Focused/active states |
| **text-primary** | `--color-text-primary` | `#241C15` | All body text — Mailchimp's warm dark brown (observed) |
| **text-secondary** | `--color-text-secondary` | `#595959` | Labels, metadata (observed) |
| **text-muted** | `--color-text-muted` | `#9D9D9D` | Placeholders, disabled (inferred) |
| **text-inverse** | `--color-text-inverse` | `#FFFFFF` | Text on dark/colored backgrounds |
| **brand** | `--color-brand` | `#FFE01B` | Mailchimp Freddie Yellow (observed) |
| **brand-fg** | `--color-brand-fg` | `#241C15` | Text on brand-yellow surfaces |
| **action** | `--color-action` | `#241C15` | Primary button background — near-black (observed) |
| **action-hover** | `--color-action-hover` | `#3D3328` | Primary button hover |
| **action-fg** | `--color-action-fg` | `#FFFFFF` | Text on action button |
| **link** | `--color-link` | `#007C89` | Teal — links, secondary interactive (observed) |
| **link-hover** | `--color-link-hover` | `#005F6A` | Link hover |
| **focus-ring** | `--color-focus-ring` | `#007C89` | Keyboard focus outline |
| **success** | `--color-success` | `#009E73` | Sent, active, healthy (inferred from Mailchimp greens) |
| **success-bg** | `--color-success-bg` | `#E6F7F2` | Success badge background |
| **success-fg** | `--color-success-fg` | `#006B4E` | Success badge text |
| **warning** | `--color-warning` | `#F9A235` | Scheduled, pending (inferred) |
| **warning-bg** | `--color-warning-bg` | `#FFF4E0` | Warning badge background |
| **warning-fg** | `--color-warning-fg` | `#8A5A00` | Warning badge text |
| **danger** | `--color-danger` | `#D63B2F` | Error, failed sends (inferred) |
| **danger-bg** | `--color-danger-bg` | `#FDECEA` | Danger badge background |
| **danger-fg** | `--color-danger-fg` | `#9A1A14` | Danger badge text |
| **info** | `--color-info` | `#007C89` | Informational — reuses teal |
| **info-bg** | `--color-info-bg` | `#E5F5F6` | Info badge background |
| **info-fg** | `--color-info-fg` | `#005460` | Info badge text |
| **neutral** | `--color-neutral` | `#595959` | Draft, unknown-status |
| **neutral-bg** | `--color-neutral-bg` | `#F0F0F0` | Neutral badge background |
| **neutral-fg** | `--color-neutral-fg` | `#3D3D3D` | Neutral badge text |

### Campaign Status Semantic Pairs

| Status | bg var | fg var | Visual |
|---|---|---|---|
| `draft` | `--color-neutral-bg` | `--color-neutral-fg` | Gray pill |
| `scheduled` | `--color-warning-bg` | `--color-warning-fg` | Amber pill |
| `sending` | `--color-brand` | `--color-brand-fg` | Yellow pill |
| `sent` | `--color-success-bg` | `--color-success-fg` | Green pill |
| `paused` | `--color-warning-bg` | `--color-warning-fg` | Amber pill |
| `error` | `--color-danger-bg` | `--color-danger-fg` | Red pill |
| `archived` | `--color-neutral-bg` | `--color-text-muted` | Muted gray |

### Anti-Slop P0 Check
- **NOT** default Tailwind indigo (`#6366f1` family) — zero usage
- **NOT** purple→blue hero gradient — flat surfaces only
- Accent is Mailchimp Freddie Yellow `#FFE01B` — distinctive, observed from brand

---

## 3. Typography

### Font Stack (confidence: observed + inferred)

**Display / UI Sans:** Mailchimp uses the proprietary "Graphik" typeface internally. For open-source web use, the nearest public equivalent is **"Inter"** (Google Fonts, free, geometric sans, near-identical x-height and optical weight).

```css
--font-sans: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto,
             "Helvetica Neue", Arial, sans-serif;
--font-mono: "JetBrains Mono", "Fira Code", "Cascadia Code", "Courier New",
             monospace;
```

Google Fonts import (add to `<head>` or `globals.css`):
```
https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap
```

### Type Scale

All sizes use a 1.25 modular ratio (Major Third) based on a 14 px base — matching Mailchimp's information-dense admin style.

| Token | CSS Var | rem | px | Weight | Line-height | Usage |
|---|---|---|---|---|---|---|
| `text-xs` | `--text-xs` | 0.75rem | 12px | 400 | 1.4 | Captions, table footnotes |
| `text-sm` | `--text-sm` | 0.875rem | 14px | 400/500 | 1.5 | Default body, table cells |
| `text-base` | `--text-base` | 1rem | 16px | 400 | 1.6 | Forms, descriptions |
| `text-md` | `--text-md` | 1.125rem | 18px | 500/600 | 1.5 | Card titles, section headers |
| `text-lg` | `--text-lg` | 1.25rem | 20px | 600 | 1.4 | Page section headings |
| `text-xl` | `--text-xl` | 1.5rem | 24px | 700 | 1.3 | Page titles, stat numbers |
| `text-2xl` | `--text-2xl` | 2rem | 32px | 700 | 1.2 | Hero stat tiles |
| `text-3xl` | `--text-3xl` | 2.5rem | 40px | 700 | 1.15 | Dashboard hero numbers |

**Font weights used:**
- 400 – body, labels
- 500 – medium emphasis (nav items, form labels)
- 600 – section headers, button text
- 700 – page titles, stat values

**Letter spacing:**
- Body/UI: `0` (no tracking)
- Uppercase labels / badges: `0.04em`
- Large stat numbers: `-0.02em` (tighten at large size)

---

## 4. Spacing & Grid

### Spatial Scale (4 px base grid)

| Token | CSS Var | Value | Usage |
|---|---|---|---|
| `space-0.5` | `--space-0-5` | 2px | Micro gaps (icon padding) |
| `space-1` | `--space-1` | 4px | Compact padding, badge gaps |
| `space-2` | `--space-2` | 8px | Inner cell padding, icon margins |
| `space-3` | `--space-3` | 12px | Form field internal padding |
| `space-4` | `--space-4` | 16px | Card padding (compact), list-item padding |
| `space-5` | `--space-5` | 20px | Button padding horizontal |
| `space-6` | `--space-6` | 24px | Card padding (default), section gaps |
| `space-8` | `--space-8` | 32px | Between sections within a page |
| `space-10` | `--space-10` | 40px | Between major page sections |
| `space-12` | `--space-12` | 48px | Page top padding |
| `space-16` | `--space-16` | 64px | Hero/header padding |

### Layout Grid

```
Sidebar width (collapsed):  64px   (icon-only rail)
Sidebar width (expanded):   240px
Top nav height:             56px
Content max-width:          1280px
Content gutter (px):        32px
Column grid:                12-col fluid
Card grid gap:              24px
```

---

## 5. Border Radii & Elevation

### Border Radii

| Token | CSS Var | Value | Usage |
|---|---|---|---|
| `radius-sm` | `--radius-sm` | 2px | Badges, tags |
| `radius-md` | `--radius-md` | 4px | Buttons, inputs, table rows hover |
| `radius-lg` | `--radius-lg` | 8px | Cards, dropdowns, tooltips |
| `radius-xl` | `--radius-xl` | 12px | Modals, large panels |
| `radius-full` | `--radius-full` | 9999px | Pill badges (status chips) |

### Shadows / Elevation

```css
--shadow-sm:   0 1px 2px 0 rgba(36,28,21,0.06);          /* Cards at rest */
--shadow-md:   0 2px 8px 0 rgba(36,28,21,0.10);          /* Dropdowns, hover cards */
--shadow-lg:   0 8px 24px 0 rgba(36,28,21,0.12);         /* Modals, popovers */
--shadow-xl:   0 16px 48px 0 rgba(36,28,21,0.14);        /* Overlays */
--shadow-focus: 0 0 0 3px rgba(0,124,137,0.30);          /* Keyboard focus ring */
```

Shadow uses the brand dark-brown color (`#241C15` → rgba) for warm coherence rather than pure black.

---

## 6. Core Component Patterns

### Top Navigation Bar
- Height: 56 px, full-width, `--color-action` (`#241C15`) background
- Logo left, primary nav links center (or omit if sidebar-primary), user avatar + notifications right
- Nav links: `--color-text-inverse` at 500 weight; active = `--color-brand` underline or yellow pill
- Transition: none (nav is always visible, no animation needed)

### Sidebar Navigation
- Width: 240 px expanded, 64 px collapsed (icon rail)
- Background: `--color-action` (`#241C15`) — matches top nav for unified shell
- Item: icon 20 px + label at `text-sm`/500 — white at rest, brand-yellow on active
- Active item: left 3 px border in `--color-brand`, bg `rgba(255,224,27,0.10)`
- Section labels: `text-xs` uppercase, letter-spacing 0.08em, `--color-text-muted` (lightened)
- Bottom: SMTP / Settings gear icon pinned

### Data Tables (Contacts, Campaigns)

```
Header row:   bg=--color-surface-raised, text=--color-text-secondary at text-sm/600
Body row:     bg=--color-surface, border-bottom=--color-border
Hover row:    bg=--color-surface-raised
Selected row: bg=#FFF8CC (brand-yellow tint), border-left 3px --color-brand
Cell padding: 12px vertical, 16px horizontal
Sort icon:    inline, same color as header text
Checkbox col: 40px fixed width
Actions col:  right-aligned, show on row-hover only (opacity 0→1, 150ms)
Pagination:   right-aligned below table, prev/next + page numbers
```

### Forms

```
Label:         text-sm/500, --color-text-primary, margin-bottom 6px
Input:         height 40px, border 1px --color-border, radius --radius-md,
               padding 0 12px, font text-sm/400, bg --color-surface
Focus:         border-color --color-link, box-shadow --shadow-focus
Error state:   border-color --color-danger, helper text --color-danger-fg
Helper text:   text-xs, --color-text-secondary, margin-top 4px
Select:        same as input + custom chevron icon right 12px
Textarea:      min-height 96px, same border/radius as input
Toggle:        40×24px pill, track bg=--color-border → --color-link when on
```

### Buttons

```
Primary:     bg=--color-action, fg=--color-action-fg, radius=--radius-md
             padding: 10px 20px, text-sm/600, no shadow
             Hover: bg=--color-action-hover
             Focus: --shadow-focus

Secondary:   bg=transparent, border 1px --color-border, fg=--color-text-primary
             Hover: bg=--color-surface-raised, border-color=--color-border-strong

Danger:      bg=--color-danger, fg=white
             Hover: bg=darken(--color-danger, 10%)

Ghost/Link:  no border/bg, fg=--color-link
             Hover: fg=--color-link-hover, underline

Icon-only:   40×40px, border 1px --color-border, radius --radius-md
             Hover: bg=--color-surface-raised

Sizes:
  sm: 8px 14px, text-xs, height 32px
  md: 10px 20px, text-sm, height 40px  ← default
  lg: 12px 24px, text-base, height 48px
```

### Status Badges / Pills

```css
/* Base */
.badge {
  display: inline-flex; align-items: center; gap: 4px;
  padding: 2px 8px; border-radius: var(--radius-full);
  font-size: var(--text-xs); font-weight: 600;
  letter-spacing: 0.04em; text-transform: uppercase;
  white-space: nowrap;
}
```

Use semantic pairs from §2 Campaign Status table. Add a 6 px colored dot (filled circle) before the label for quick scan.

### Cards / Stat Tiles (Dashboard)

**Stat Tile:**
```
Width: flex 1, min 180px
Padding: 24px
Border: 1px --color-border
Border-radius: --radius-lg
Shadow: --shadow-sm
Background: --color-surface
Label: text-xs/600, --color-text-secondary, uppercase, tracking 0.06em
Value: text-2xl/700, --color-text-primary, margin-top 8px
Delta: text-sm, green/red with ↑↓ arrow, margin-top 4px
Icon: 24px, top-right corner, --color-text-muted
```

**Content Card:**
```
Padding: 24px
Border: 1px --color-border
Border-radius: --radius-lg
Shadow: --shadow-sm
Card header: text-md/600, border-bottom 1px --color-border, padding-bottom 16px, margin-bottom 16px
```

### Empty States

```
Container: flex column, align center, gap 16px, padding 48px 24px
Icon: 48px, --color-text-muted (use outline icon set e.g. Heroicons)
Title: text-lg/600, --color-text-primary
Description: text-sm, --color-text-secondary, max-width 340px, text-center
CTA button: Primary button (if actionable) or Secondary button
```

### Modals

```
Overlay: rgba(36,28,21,0.50) — warm dark overlay, not cool black
Panel: --color-surface, radius --radius-xl, shadow --shadow-xl
Width: 480px default (sm: 360px, lg: 640px, xl: 800px)
Header: padding 24px 24px 0, title text-lg/700, close X top-right
Body: padding 24px
Footer: padding 0 24px 24px, flex row-reverse, gap 8px (primary right)
Animation: opacity 0→1 + translateY(8px→0), 200ms ease-out
```

---

## 7. Motion & Interaction

- **Duration fast:** 100 ms — tooltips appear, badge flicker
- **Duration default:** 200 ms — dropdowns, modals, row hovers
- **Duration slow:** 300 ms — page transitions (if any)
- **Easing:** `cubic-bezier(0.2, 0, 0, 1)` (ease-out variant — enters quick, settles soft)
- **Rule:** No looping or decorative animation. Motion is functional — confirms state change or reveals element.
- **Reduced motion:** All transitions wrap `@media (prefers-reduced-motion: reduce) { transition: none; }`

---

## 8. Voice & Brand

- **Tone:** Friendly, direct, encouraging. "Create campaign" not "Initialize mailing job."
- **Action verbs:** Send, Schedule, Preview, Archive, Duplicate — short imperative.
- **Numbers:** Format large numbers with comma separators (12,345 subscribers). Percentages to 1 decimal (48.3% open rate).
- **Empty state copy:** Warm, non-judgmental. "No campaigns yet — start by creating one." Never "No data found."
- **Confirmation modals:** State the consequence clearly. "Delete list?" → "This will permanently delete the list and remove all 1,200 contacts from it. This cannot be undone."

---

## 9. Anti-Patterns (Exact Behaviors to Avoid)

1. Default Tailwind indigo (`#6366f1` / `#4f46e5`) as any role — use the teal `#007C89` for links/interactive.
2. Hero two-stop gradient (purple→blue, blue→cyan) on any surface — flat colors only.
3. Pure black (`#000000`) text — always use warm dark `#241C15`.
4. Pure white (`#FFFFFF`) page background — use `#FAFAF8` warm off-white.
5. Shadow-heavy cards (large `blur: 40px`) — elevation is subtle, `blur: 8px` max.
6. Pill buttons as primary CTA — primary buttons have `--radius-md` (4px), pills only for status badges.
7. Color-only status communication — always pair color with a text label.
8. Sticky headers on data tables without proper z-index management — test sticky at all scroll positions.
9. Over-animation — no auto-playing lottie, no pulsing elements in idle state.
10. Full-page loading skeletons instead of row-level loading in tables — prefer inline spinners per section.

---

## Listmonk OSS Counterpoint Notes

Listmonk uses a lighter, slightly colder palette (Bootstrap-derived) and a more developer-facing tone. Key deltas from Mailchimp that we intentionally **do not adopt**:
- Cold gray backgrounds (`#F8F9FA`) → we use warm off-white
- Default Bootstrap blue primary → we use warm dark + teal
- Higher information density with less whitespace → we keep 24 px gutters
- No brand personality in empty states → we add warm copy and illustrated placeholders
