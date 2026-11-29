# DESIGN.md — "Clinical Slate & Teal" Design System

> **Purpose:** This file defines the visual design system of the Radha Krishna Hospital Management System (HMS) so UI primitives, surfaces, typography, and controls stay consistent with [`src/app/globals.css`](file:///c:/Users/DELL/Desktop/HMS/src/app/globals.css).

All hex values below are synchronized directly with `:root` and `@theme inline` in `src/app/globals.css`. Treat `globals.css` CSS variables as the runtime source of truth; never scatter hard-coded brand hexes in components.

---

## 1. Design Character

A calm, high-contrast, clinical healthcare interface built for fast reception triage, mobile doctor consultations, IP ward management, and thermal/A4/A5 printing. Crisp white elevated cards sit over a cool slate canvas (`#F8FAFC`), anchored by a single deep clinical teal (`#0D5C52`) for primary actions, selected states, and active queues.

Five core principles:

1. **Layered slate surfaces.** Crisp white cards (`#FFFFFF`) sit over a `#F8FAFC` canvas, paired with `#F1F5F9` nested tiles and `#E2E8F0` soft borders.
2. **Consistent modern radii.** Main cards `16px`, inner tiles `12px`, inputs/buttons `10px`, status/nav tabs `9999px` (pill).
3. **One dominant primary action.** Deep clinical teal (`--green-900` `#0D5C52`) marks the single primary button or active tab on any view.
4. **Accessible status pairing.** Every status uses a soft tinted background + border + dark readable text + icon/dot and an explicit text label — never color alone.
5. **Fast clinical scannability.** Token numbers, UHIDs, phone numbers, and prices render with `tabular-nums`; minimum mobile input size is `16px` (`text-base sm:text-sm`) to prevent iOS Safari zoom.

---

## 2. Design Tokens

### 2.1 Colour

#### Neutrals (surfaces and ink)

| Token | Hex | Use |
|---|---|---|
| `--bg-canvas` | `#F8FAFC` | App canvas background behind cards |
| `--bg-card` | `#FFFFFF` | Main cards, panels, dialogs |
| `--bg-tile` | `#F1F5F9` | Tiles nested inside cards, secondary list rows, disabled controls |
| `--bg-raised` | `#FFFFFF` | Floating controls: nav pill bar, inputs, dropdowns |
| `--line-soft` | `#E2E8F0` | Card borders, row dividers, input borders |
| `--line-strong` | `#CBD5E1` | Hover borders, checkboxes, scrollbar thumbs |
| `--text-strong` | `#0F172A` | Headings, patient names, key metrics (WCAG AAA contrast) |
| `--text-body` | `#334155` | Regular body text |
| `--text-muted` | `#64748B` | Secondary labels, helper text, metadata |
| `--text-faint` | `#94A3B8` | Placeholders, disabled text, axis ticks (not for critical copy) |

#### Clinical Teal Brand Scale (`--green-*` / `--sage-*`)

| Token | Hex | Use |
|---|---|---|
| `--green-950` | `#083D37` | Deep hover / darkest brand ink |
| `--green-900` | `#0D5C52` | Primary CTA buttons, selected tabs, logo/user anchors |
| `--green-800` | `#0E695F` | Interactive brand links, secondary icons, doctor labels |
| `--green-700` | `#0F766E` | Hover state for primary CTA, strong accents |
| `--green-600` | `#0D9488` | Focus outlines, active rings, token borders |
| `--green-300` | `#5EEAD4` | Soft bright accents |
| `--green-200` / `--sage-200` | `#99F6E4` / `#CCFBF1` | Highlight borders, text selection |
| `--green-100` / `--sage-100` | `#CCFBF1` / `#F0FDFA` | Active bottom-nav pill, soft accent tint surfaces |
| `--green-50` | `#F0FDFA` | Subtle brand pill background (e.g. `24/7 Desk`, doctor summaries) |

#### Chart and accent colours

| Token | Hex | Use |
|---|---|---|
| `--gold-500` | `#D97706` | Primary warm amber highlight / clinical presets |
| `--lilac-300` | `#C084FC` | Secondary analytics series |
| `--leaf-400` | `#34D399` | Positive trend highlight |

#### Semantic Status Colours

Always pair a dot/icon and explicit text label inside a pill or status container:

| State | Dot / Accent | Background | Border | Text | Meaning |
|---|---|---|---|---|---|
| Info / active | `#0284C7` | `#F0F9FF` | `#BAE6FD` | `#075985` | In consultation, sugar flag, expected today |
| Success | `#059669` | `#ECFDF5` | `#A7F3D0` | `#065F46` | Completed, sent/confirmed, recognized patient |
| Warning | `#D97706` | `#FFFBEB` | `#FDE68A` | `#92400E` | Waiting in queue, due tomorrow, BP flag |
| Danger | `#DC2626` | `#FEF2F2` | `#FECACA` | `#991B1B` | Errors, overdue alerts, destructive actions |

### 2.2 Typography

**Family:** `Inter` (`--font-sans`) for UI/body/inputs and `Plus Jakarta Sans` (`--font-heading`) for headings, loaded via `next/font/google`. System sans fallbacks included.

**Numeric discipline:** `.tabular-nums` and `.font-mono` enforce `font-variant-numeric: tabular-nums` on tokens, UHIDs, dates, fees, and wait times.

| Role | Size / line-height | Weight | Colour |
|---|---|---|---|
| Page title | `20px–30px` responsive | `700` | `--text-strong` |
| Page subtitle | `12px–14px` | `400` | `--text-muted` |
| Card title | `16px–20px` | `500–600` | `--text-strong` |
| Hero Token / KPI | `24px–96px` | `700–900` | `--green-900` / `--text-strong` |
| List primary text | `14px` / `20px` | `600` | `--text-strong` |
| List secondary text | `12px` / `16px` | `400–500` | `--text-muted` |
| Mobile input text | `16px` (`text-base sm:text-sm`) | `400` | `--text-strong` |
| Status pill label | `12px` / `16px` | `600` | Semantic `*-text` |

### 2.3 Radii & Elevation

| Token | Value | Use |
|---|---|---|
| `--r-card` | `16px` | Main cards, dialogs |
| `--r-tile` | `12px` | Nested tiles, queue rows, alerts |
| `--r-control` | `10px` | Inputs, selects, primary/secondary buttons |
| `--r-pill` | `9999px` | Top nav tabs, status pills, search inputs, filter chips |

- `--shadow-subtle`: `0 1px 2px rgba(15, 23, 42, 0.04)`
- `--shadow-card`: `0 1px 3px rgba(15, 23, 42, 0.05), 0 10px 25px -5px rgba(15, 23, 42, 0.03)`
- `--shadow-float`: `0 4px 20px -2px rgba(15, 23, 42, 0.08)`
- `--shadow-hover`: `0 10px 30px -4px rgba(15, 23, 42, 0.1)`

---

## 3. Components & Interaction Rules

1. **Buttons ([`button.tsx`](file:///c:/Users/DELL/Desktop/HMS/src/components/ui/button.tsx))**: Primary (`--green-900`), Secondary (white + `--line-soft`), Tertiary/Ghost, Danger (`--danger`). Touch height `>= 42px–46px` for standard/primary CTAs.
2. **Inputs & Selectors ([`input.tsx`](file:///c:/Users/DELL/Desktop/HMS/src/components/ui/input.tsx))**: Height `44px`, `aria-invalid` + `aria-describedby` bound to inline field error messages, `16px` text on mobile.
3. **SearchInput ([`shared.tsx`](file:///c:/Users/DELL/Desktop/HMS/src/components/ui/shared.tsx))**: Pill-shaped search bar with an explicit labelled Clear (`×`) button when populated that resets the query and restores focus to the input.
4. **Accessible Dialogs ([`dialog.tsx`](file:///c:/Users/DELL/Desktop/HMS/src/components/ui/dialog.tsx))**: Shared modal primitive with `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, focus trapping, `Escape` dismissal, initial-focus support (safe action first on destructive prompts), and opener focus restoration.
5. **Toast & Inline Feedback ([`toast.tsx`](file:///c:/Users/DELL/Desktop/HMS/src/components/ui/toast.tsx))**: Non-blocking accessible toast announcements (`role="status"` / `aria-live="polite"`) replacing browser `alert()` dialogs, paired with persistent inline banners for actionable errors.
6. **Print Layouts ([`globals.css`](file:///c:/Users/DELL/Desktop/HMS/src/app/globals.css))**: Dedicated `@media print` rules stripping `.no-print`, navigation, and modal backdrops while preserving `.paper-a4`, `.paper-a5`, `.paper-thermal` (`80mm`), and `.paper-thermal-58` (`58mm`) margins and `break-inside: avoid` blocks.

---

## 4. Accessibility & Motion

- Focus rings: `2px solid var(--green-600)` with `2px` offset (`*:focus-visible`).
- Respects `@media (prefers-reduced-motion: reduce)`.
- All dialogs trap focus and close on `Escape`; toggle pills expose `aria-pressed`.
- Safe area padding (`pt-safe`, `pb-safe`) prevents content from overlapping iOS notches or home bars, and `/doctor/prescribe` hides the shell mobile bottom nav whenever its sticky consultation footer is active.
