# AuraLx design system

Tokens, CSS and React components for AuraLx tools. The billing platform (`apps/web`) is built only from this package. New tools should be too.

## See and edit it: Theme Studio

Run `npm run dev` and open **http://localhost:5173/#/design-system** (or the palette icon in the top bar, or Settings → Theme Studio).

| Tab | What you can change |
|---|---|
| **Shades** | Each colour scale (brand blue, neutrals, success, warning, danger, dark surfaces). Pick a base colour and click *Generate shades* for all steps, or edit a single step |
| **Colours** | The semantic colours (background, text, border, brand, success, warning, danger, chart), separately for the Light and Dark theme. A contrast check shows WCAG AA pass or fail as you edit |
| **Components** (includes Topbar, Sidebar and Nav: the dark title band and menu gradients, colours and direction) | Per component (button, input, card, badge, table, stat card, nav, dialog): size, radius, padding, font size and colours |
| **Other tokens** | Fonts, type scale, spacing, radius, control sizes, motion, shadows |
| **Save & share** | Download `tokens.json`, import one, see your changes as CSS, reset everything |

The right side is a live preview of every component, and every screen of the app restyles as you edit. Changes are saved with the app settings (`cfg.theme`), survive reloads, and are included in backups. They are stored as small overrides on top of the built-in tokens, so *Reset* always returns to the shipped design.

**Making a change permanent in code or Figma:** Save & share → *Download tokens.json*. Load that file in Figma with Tokens Studio, or replace `tokens/tokens.json` here and run `npm run tokens`.

**Component tokens** (`component.button.height`, `component.card.radius`, `component.table.headerBg` …) sit between the palette and the CSS: component CSS reads only these, they reference semantic tokens by default, and changing one changes that component everywhere. To make a new component configurable, add its tokens to `tokens.json` and read them in `components.css`.

Themes are applied by `overridesToCss` in `src/theme.js`. Values are checked first (no `;`, braces, `url()`, `@import` …), so a tampered backup cannot inject CSS.

## Tokens: one source, three outputs

`tokens/tokens.json` is the source of truth, in **Tokens Studio for Figma** format:

| Set | Holds | Becomes |
|---|---|---|
| `global` | Primitives: colour scales (blue, slate, navy, green, amber, red), font, spacing, radius, sizes, motion, z-index, and **component** shape tokens | `--color-blue-500`, `--space-4`, `--radius-lg` … on `:root` |
| `light` | Semantic tokens that reference primitives, e.g. `{color.slate.50}`, and component colour tokens | `--color-bg-canvas: var(--color-slate-50)` on `:root` |
| `dark` | The same semantic names with dark values | Overrides under `prefers-color-scheme: dark` (unless `data-theme="light"`) and under `[data-theme="dark"]` |

- **Figma:** install the Tokens Studio plugin, then load `tokens.json`. It reads the `global`, `light` and `dark` sets and the two themes in `$themes`. Push changes back to this file.
- **Code:** after editing `tokens.json`, run `npm run tokens`. That rewrites `src/styles/tokens.css`. Never edit `tokens.css` by hand.
- A final `default` segment is dropped from the CSS name, so `color.brand.default` becomes `--color-brand`.

### Rules
- Components use **semantic** tokens (`--color-bg-surface`, `--color-text-secondary`, `--color-brand`, `--color-danger-subtle` …), never primitives or raw hex. That is what makes dark mode work.
- Primary actions use `--color-brand` (blue 600). White text on it passes WCAG AA. The lighter `blue 500` (`#0d99ff`, the v8 brand) is kept for focus rings and accents.
- Money and quantities use tabular numbers (`.ds-num`, or the `num` table column) and are right-aligned.
- Status is shown in form as well as colour: use a `Badge` with a tone, not coloured text alone.
- Chart series colours are `--color-chart-1…8`. Users can override route colours in Settings, so charts take colours from config first.
- The printed bill (`.sheet` in the app) is paper: it keeps a fixed light look in both themes on purpose.

## Responsive and accessibility standards

These are enforced by tests (`npm test`), not just documented.

| Area | Standard | How it is met |
|---|---|---|
| Layout | No horizontal page scroll from 320px to 1920px; wide tables scroll inside their own box | Responsive grids, `DataTable` wrapper, breakpoints below |
| Breakpoints | 600px phone · 860px menu becomes a strip · 1100px compact desktop | `responsive.css` and component media queries |
| Touch (`pointer: coarse`) | Tap targets at least 44px; form text 16px (stops iOS zooming into fields) | `responsive.css` raises `--size-control-*` and nav height on touch devices |
| Text size | Nothing below 12px; sizes, spacing and radii are `rem`, so they follow the user's browser font setting (WCAG 1.4.4) | `tokens.json` |
| Contrast | Text 4.5 : 1 (AA), including hints, links and status text on cards, gradients and tints, light and dark | token tests in `tests/theme.test.js` |
| Keyboard | Everything reachable and visible focus; skip link; tables that scroll are focusable; tabs use arrow keys; dialogs trap focus and return it | `Tabs`, `Modal`, `DataTable`, `.ds-skip` |
| Structure | One `h1` per page, cards are `h2`, sub-sections `h3`; `header`, `nav`, `main` landmarks; unique page title per screen; table headers have `scope` | `PageHeader`, `Card`, `DataTable`, `App` |
| Phones / iPad | Phones (≤600px): bottom menu bar, bottom-sheet dialogs, decimal keypad on number fields; iPad: top strip in portrait, side menu in landscape; no tap delay | `responsive.css`, `Input` |
| Safe areas | Notches and rounded corners do not cover content | `env(safe-area-inset-*)` on the title band, menu strip and page |

When you add a component: give it a visible name (text or `aria-label`), keep targets 44px on touch by using the shared control sizes, and use semantic tokens (never raw colours) so contrast tests keep covering it.

## Components

```jsx
import { Button, Card, DataTable, StatCard, useToast } from '@auralx/design-system';
import '@auralx/design-system/styles.css';   // once, in the app entry
```

| Component | Purpose / key props |
|---|---|
| `Button` | `variant` primary · secondary · ghost · danger; `size` sm · md · lg; `icon`; icon-only when there are no children (give it a `label`) |
| `LinkButton` | External link styled as a button (WhatsApp links) |
| `ConfirmButton` | Two-click destructive action: first click arms it, second click (within 3 s) runs `onConfirm`. Use for every delete |
| `Input`, `Select`, `Field`, `TextField`, `SelectField` | Form controls. `Select` takes `options` (`[{value,label}]` or strings) and `placeholder` |
| `CommitInput` | Edits locally, calls `onCommit` on blur or Enter. Use for inline-editable tables |
| `SearchInput` | Input with a search icon |
| `Card` | Surface with `title`, `subtitle`, `actions`, `tone` (warning · danger), `flush` (table flush to the edges). Add `collapsible` + `open` + `onToggle` + `summary` for a section that starts closed |
| `DataTable` | Configurable table: `columns [{key, header, num, actions, render}]`, `rows`, `foot`, `empty`, `rowTone`, `scroll` |
| `KeyValueTable` | Label / value summary rows `[[label, value, tone?]]` |
| `StatCard` | KPI tile: `label`, `caption`, `value`, `meta`, `icon`, `tone`, `trend {pct,label}`, `progress {value,label}`, `split`, `splitLabel`, `splitOpen` + `onSplitToggle` (fold the split under a "Collection details" toggle), `onClick` (drill-down; the card and its link button both call it). In a `Grid variant="stats"` each tile keeps its own height, so one tile opening never resizes the others |
| `Trend`, `Progress` | Change chip (▲ 12% vs yesterday) and a labelled progress bar |
| `Badge` | Status pill: `tone` neutral · success · warning · danger · info |
| `Segmented`, `Tabs` | Small option switch; underlined section tabs |
| `Modal` | Dialog with `title`, `footer`, Escape and backdrop close |
| `ToastProvider`, `useToast` | Notifications: `toast('Bill saved')` |
| `PageHeader`, `EmptyState`, `Toolbar`, `Grid`, `Stack`, `Spacer` | Page structure and layout. `Grid variant`: auto · form · 2 · stats |
| `Topbar`, `Sidebar`, `UserChip`, `ThemeSwitch` | App shell |
| `Icon` | 24 px stroke icons, `name` from `ICONS` |

CSS classes are prefixed `ds-` (BEM-style: `ds-card__title`, `ds-btn--primary`). App code should not restyle `ds-` classes. Add a variant here instead, so every tool gets it.
