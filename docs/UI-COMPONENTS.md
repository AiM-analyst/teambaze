# @teambaze/ui — Component Reference (Phase 0)

Zero-dependency React 18 primitives. Styles live in co-located `*.css` files,
aggregated by `src/all.css` (imported once in `apps/web/app/layout.tsx`).
Import CSS via the barrel only — component files contain no CSS imports so
`transpilePackages` + plain `tsc` both work. Barrel: `packages/ui/src/index.ts`.

All props are strict-typed; no `any`; keyboard accessible (see notes per component).

| Component | File | Variants / props | Accessibility |
|---|---|---|---|
| Button | `Button.tsx` | `primary / secondary / ghost / destructive / social`; `sm / md / lg`; `loading`, `fullWidth` | `aria-busy` while loading; arrow hidden from AT |
| TextInput / Textarea / Select | `forms.tsx` | `label, id, error, hint, required` | label-linked; `aria-invalid`; error in `role="alert"`; hint/error via `aria-describedby` |
| SearchInput | `SearchInput.tsx` | placeholder passthrough | `role="searchbox"`, sr-only label |
| Card / StatCard | `Card.tsx` | `as`, `padded`; StatCard `tone: default / mint / periwinkle / danger` | semantic `article`/`section` |
| Badge / Chip | `Badge.tsx` | `mint / periwinkle / slate / danger / warning / neutral`; Chip is a toggle button | `aria-pressed` on Chip |
| Table | `Table.tsx` | generic `Column<T>` + `render`; numeric alignment; empty state | scroll `region` with label; sr-only caption; `scope="col"` |
| Modal | `Modal.tsx` | `open, onClose, title` | `role="dialog" aria-modal`; Esc closes; focus to close button; body scroll lock |
| Drawer | `Drawer.tsx` | `side: left / right` | same dialog pattern as Modal; mobile nav host |
| DropdownMenu | `DropdownMenu.tsx` | `align: left / right`; link or action items; `destructive` | `aria-haspopup/expanded`; Esc + outside-click close |
| Tabs | `Tabs.tsx` | `defaultTab` | tablist pattern; arrow-key roving focus; correct tab/tabpanel wiring |
| Avatar | `Avatar.tsx` | `sm / md / lg` | `role="img"` + `aria-label` with full name |
| Alert | `Alert.tsx` | `info / success / warning / danger`; optional `title` | `role="alert"` for warning/danger, `status` otherwise |
| ProgressBar | `ProgressBar.tsx` | `mint / periwinkle` | `role="progressbar"` with value/min/max/label |
| Spinner | `Spinner.tsx` | `sm / md / lg` | `role="status"` + sr-only label |
| EmptyState | `EmptyState.tsx` | `title / description / action` | plain content block |

Conventions: `tb-` class prefix; token vars only (no literal colors); `:hover`
never the sole affordance (focus-visible halo in `globals.css`); reduced-motion
respected globally.
