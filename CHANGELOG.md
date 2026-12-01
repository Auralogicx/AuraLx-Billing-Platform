# Changelog

Each entry: version · date · what changed · tests added · baseline changed (yes/no + values) · manual checks · harness result line.

## v9.9 · 2026-11-29 · Sales report: Discount tile removed
- **Sales report (Dashboard, View report), first section:** the Discount tile is removed. The other eight tiles and the section's layout are unchanged. (A redesign of this section was tried and reverted at your request.)
- **Not changed:** the discount total is still calculated in the data (`salesReport` returns it) and still appears in the Bills tables where it belongs.
- **Tests:** one UI test (eight tiles in order, no Discount, figures).
- **Baseline changed:** no.

## v9.8 · 2026-11-29 · Dark theme in greys: dark chrome, dark grey page, medium dark grey cards
- **Dark theme layers, darkest to lightest:** left menu (flat charcoal 900) and title band (charcoal 900 to 800 gradient); page area (charcoal 800 to 900 gradient); cards and sections inside the page (medium dark grey gradient, charcoal 700 to 600). The light theme is unchanged (white cards, light grey page, dark grey band).
- **Title band** is now darker in the dark theme than in the light theme (it was identical in both before).
- **Dark surface colours** moved from navy to charcoal: page, card, subtle, hover, borders, text greys, inputs (a darker well inside cards), selected switch options. Error text is brighter (`#ffa08c`) so it stays AA on the lighter cards. Brand blue, status colours and chart colours are unchanged.
- **Tokens:** `component.card` now has `from`, `to` (per theme; light is flat white) and `angle` (global); `card.bg` removed. Editable in Theme Studio, Components, Card.
- **Tests:** design-system test rewritten as a layer check for both themes (chrome darkest, then page, then cards; text AA on both card gradient ends, including error, link and hint text; inputs stand out). New UI test for card gradients and text/input contrast in both themes; band test updated.
- **Baseline changed:** no.

## v9.7 · 2026-11-29 · Dark grey page in the dark theme
- **Dark theme:** the page area (right of the menu) is a dark grey gradient (charcoal 850 to 950) instead of deep navy, matching the grey menu and title band. Cards keep their existing dark surface colour. The light theme is unchanged.
- **Tokens:** new `color.charcoal.850`; `navy.850` removed (unused). The shade generator in Theme Studio now handles step 850.
- **Tests:** design-system test (dark page is grey and darker than cards; generator monotonic with 850); UI page-background test checks the dark stops are grey.
- **Baseline changed:** no.

## v9.6 · 2026-11-29 · Flat dark grey menu in the dark theme
- **Dark theme:** the left menu is a flat dark grey (charcoal 800), with no gradient and no shine. The light theme menu is unchanged (medium charcoal gradient with a faint shine). The menu edge line is charcoal 600 in dark so it separates from the page.
- **Tokens:** `component.sidebar.shineStrength` moved from the shared set to the per-theme sets (light 5%, dark 0%). Theme Studio's Components tab now lists such non-colour per-theme settings as value editors ("colours and effects"). Setting a gradient's start and end to the same colour gives a flat colour.
- **Tests:** design-system chrome test splits the menu rules by theme; UI test for the flat dark menu (equal stops, dark grey, readable text, no shine) and that light keeps its gradient.
- **Baseline changed:** no.

## v9.5 · 2026-11-29 · Light grey page, dark grey band, grey selected pills
- **Both themes:** shine reduced (title band 12% to 6%, menu 10% to 5%). Title band is now a dark grey gradient (charcoal 800 to 600) that is **identical in light and dark**. The company name in the band is bolder (weight 700, token `component.topbar.titleWeight`).
- **Light theme:** the page area (right of the menu) is a light grey gradient (charcoal 50 to 200). The selected menu item is a raised medium grey gradient (charcoal 500 to 400) with a soft inner highlight, like the menu.
- **Dark theme:** the page area is a deep navy gradient (navy 900 to 850, new `navy.850`) that stays darker than the cards so they still lift off it. The selected menu item uses the same medium grey gradient, which is lighter than the dark menu, so it reads clearly. Selected switch options (the Light/Dark/Daily/Weekly style switches in content) are lighter than their track in dark (`component.seg.*`).
- **Tokens:** `component.canvas` (from, to, angle), `component.nav` (activeFrom, activeTo, activeAngle; `activeBg` removed), `component.seg` (trackBg, activeBg, activeText), `component.topbar.titleWeight`. All editable in Theme Studio (Components tab).
- **Tests:** design-system chrome test rewritten (band same in both themes, dark grey; menu medium; faint slim shine; AA text everywhere incl. on the shine and at the end of the selected label; page backgrounds; switches). UI: 4 chrome tests (band and menu stops, bold title, shine strength; light/dark page backgrounds and identical band; selected pill and switches in both themes; controls on the band).
- **Baseline changed:** no.

## v9.4.1 · 2026-11-29 · Medium charcoal with a slim shine
- **Look:** the title band and menu moved from near-black to a medium charcoal (light theme: charcoal 500 to 700; dark theme: one step darker, 600 to 800), so the gradient is clearly visible end to end. A slim diagonal highlight (the shine) runs across each panel: the band's sits in the empty middle, the menu's in the empty lower part.
- **Tokens (Theme Studio, Components, Topbar / Sidebar):** `shine` (colour), `shineAngle`, `shinePos`, `shineWidth` (smaller = slimmer), `shineStrength`, next to the existing gradient colours and angle. Set strength to 0% to switch the shine off.
- **Readability:** active menu item is now a dark pill on the lighter menu; controls on the band are dark pills; muted text moved to charcoal 200. Light text keeps at least 4.5 : 1 on both gradient ends and on the brightest point of the shine (tested, both themes).
- **Tests:** design-system chrome test rewritten (medium, not near-black; visible gradient; slim, subtle shine; AA everywhere); UI chrome test checks two gradient layers, medium stops, visible difference.
- **Baseline changed:** no.

## v9.4 · 2026-11-29 · Dark grey title band and menu
- **Look:** the title band and the left menu are now dark with a grey gradient, in both themes: the band runs left to right (charcoal 900 to 700), the menu top to bottom (900 to 950). The page area keeps its light (or navy) canvas, so the chrome contrasts with the content. Active menu item is a lighter grey pill with a blue icon; theme switch, buttons and the user chip are restyled for the dark band.
- **Tokens:** new `color.charcoal` scale (50 to 950, cool greys). New component tokens: `topbar` (from, to, angle, border, text, textMuted, control, hover), `sidebar` (from, to, angle, border), `nav` (text, groupLabel, hoverBg, activeBg, activeText, activeIcon). All editable in Theme Studio, Components tab (Topbar, Sidebar, Nav) and Shades tab (charcoal). The Studio's contrast check now includes the band and menu text.
- **Mobile:** the menu becomes a horizontal strip under the band with a left-to-right version of the same gradient.
- **Tests added:** design-system test (text is AA on both gradient ends, light and dark; chrome is dark); UI: gradients, grey stops and contrast, controls readable in both themes with the page body staying light, Studio edits of band colour, angle and menu colour.
- **Baseline changed:** no.

## v9.3.1 · 2026-11-29 · Tiles expand independently
- **Bug fixed:** opening one tile's "Collection details" made the other tiles grow too. Cause: the four tiles shared row lines (CSS subgrid) to line up their parts, so a taller row stretched every tile. The shared rows are removed; each tile now has its own height (`align-items: start` on the stats grid). To keep the tops level without shared rows, every tile reserves the trend line's space (the Outstanding tile has no comparison, so it shows an empty slot).
- **Test added:** opening each tile in turn (and two at once) leaves the other tiles' height and position unchanged, and the collapsed toggles line up.
- **Baseline changed:** no.

## v9.3 · 2026-11-29 · Tile details fold, search-first customer summary
- **Tiles:** the Yet to collect / Prev. bal collected figures now sit under a "Collection details" toggle inside each of Today, This week, This month and Outstanding balance. Collapsed by default, opened per tile, remembered in this browser (`dash_tiles`). The tile is no longer a single button (a toggle cannot live inside a button): click the card or its "View report ›" link to drill down.
- **Consolidated payment summary:** no longer a collapsible card. It shows only the search box until a customer name or phone number (3+ digits) is typed. A match opens the summary (statement, due date, partial payment, ledger, print). Several matches show choice buttons and the first is shown. No match shows "Data not found for the given name or number." Clear minimises it again. "Pay" in the collection list fills the search with that customer.
- **Sections below** (sales chart, WhatsApp reminders, statistics, balance collection) are unchanged: collapsed and expandable, remembered, Expand all / Collapse all.
- **Design system:** `StatCard` takes `splitOpen` + `onSplitToggle` (and `splitToggleLabel`); without them the split is always shown (Reports).
- **Tests:** 1 domain test (`searchCustomers`); UI: tile folds (default, per tile, remembered), summary minimised / by name / by phone / not found / clear, several matches. Existing dashboard tests updated.
- **Baseline changed:** no.

## v9.2 · 2026-11-29 · Dashboard tiles and collapsible sections
- **Tiles redesigned:** icon beside the title, headline figure, a trend chip against the previous period (yesterday / same days last week / same days last month), a "collected" progress bar, and the Yet to collect / Prev. bal collected split. Tiles share row lines, so equal parts line up across the four tiles. A tile with no bills says "No bills yet" instead of showing a wall of zeros.
- **Outstanding balance tile:** now has the Yet to collect and Prev. bal collected split, labelled "This month" (unpaid on this month's bills; earlier balances collected this month), and an overdue progress bar.
- **Collapsible sections:** customer statement, sales chart, WhatsApp reminders, statistics and balance collection are collapsed by default, each with a one-line summary. The choice is remembered in this browser (`dash_sections`). Expand all / Collapse all. The "Pay" button in the collection list opens the statement and focuses the amount. Hidden sections are not rendered, so the chart maths only runs when it is open.
- **Design system:** `Card` takes `collapsible`, `open`, `onToggle`, `summary`. New `Trend` and `Progress` components. `StatCard` takes `trend`, `progress`, `splitLabel`.
- **Domain:** `comparePeriods`, `pctChange`.
- **Tests added:** 2 domain tests; 3 UI tests (collapsed by default, remembered, expand/collapse all; tile trend, progress and split; Pay opens the statement). Two existing dashboard UI tests now expand their section first.
- **Baseline changed:** no.

## v9.1 · 2026-11-29 · Theme Studio
- **New:** Theme Studio at `#/design-system` (palette icon in the top bar, Settings → Theme Studio). Edit colour shades (with a shade generator), semantic colours for light and dark, per-component size, radius, spacing and colours, and raw tokens. Live preview plus the whole app updates instantly. A contrast check shows WCAG AA pass or fail. Save, download or import `tokens.json` (Figma / Tokens Studio format) and reset.
- **Design system:** new component tokens (button, input, card, badge, table, stat, nav, topbar, modal); component CSS now reads them. New `src/theme.js` engine (token resolver, CSS builder, shade generator, contrast, export/import diff); `build-tokens.mjs` uses it. A rebuild of `tokens.css` differs from v9 only by the added component variables.
- **Storage:** edits live in `cfg.theme` (absent when nothing is changed, so old data needs no migration) and travel with backups.
- **Security:** overrides are untrusted text going into a `<style>` element, so values are validated (no `;`, braces, `url()`, `@import`, comments) before use. A tampered config or backup cannot inject CSS (tested).
- **Tests added:** `packages/design-system/tests/theme.test.js` (10 tests) and 6 Studio UI tests (live restyle and persistence and reset, component sizing, dark-only overrides, contrast fail, CSS injection blocked, tokens.json export and import).
- **Baseline changed:** no. **Harness:** `33 passed, 0 failed` (domain + design system) · `20 passed, 0 failed (React app)`.

## v9 · 2026-11-29 · React rebuild + design system
- **New app:** `apps/web` (React 18 + Vite 6.4.6). Every v8 screen and workflow is rebuilt: dashboard, new bill, bills, customers and ledger, stock (overview, inward, outward), outward register, sales and transport, employees and payroll, settings, tile reports, login and role menus. `billing-platform.html` (v8) is unchanged and stays as the reference.
- **Design system:** `packages/design-system`. Tokens are in Tokens Studio (Figma) format, compiled to CSS variables for light, dark and auto themes, plus 20+ React components and a live reference at `#/design-system`.
- **Architecture:** pure domain layer (`src/domain`, v8 logic ported 1:1) and a storage adapter layer (localStorage now, REST for the planned .NET services, see `docs/api-contract.md`). Hash URLs per screen.
- **UX changes:**
  - Sidebar grouped by area, "New bill" button in the top bar.
  - Receive payment opens a dialog.
  - Status badges, empty states, sticky table headers, wide tables scroll sideways.
  - Customer filter on the Customers page; register KPI tiles filter the register.
  - WhatsApp links always use `waLink`.
  - The primary button colour is blue 600 instead of the v8 brand blue (#0d99ff), so white text meets the WCAG AA contrast ratio.
- **Behaviour change:** bill save times (`t`) are now strictly increasing (`saveStamp`). In v8, two bills saved in the same millisecond had equal `t`, so `shiftLater` skipped the later one. Existing data is unaffected.
- **Kept on purpose (v8 quirks):** deleting a bill does not shift later bills' printed Old Balance. PINs are still stored in plain text in the browser and must be hashed server-side once there is a backend.
- **Storage compatibility:** same `bb_` keys, `bills-YYYY-MM` partitions and backup format `{app, v:1, data}`. A v8 backup imports unchanged (UI test).
- **Tests added:**
  - `apps/web/tests/domain/domain.test.js`: 23 tests. They port the v8 behaviour tests and add new cases: customer change on edit, same-millisecond saves, inward with linked trip, approval validation, auto-picked outward entry, backup merge, reports and reminders. The golden baseline matches `tests/baseline.json` exactly (all 103 values).
  - `apps/web/tests/ui/run.mjs`: 14 Playwright tests against the production build. They cover the bill flow, payment dialog, dashboard payment, customers, inward, outward approval, roles and login, XSS, reload persistence, v8 backup import, every view and theme, and no horizontal scroll at 375 px.
- **Baseline changed:** no.
- **Manual checks:** light, dark and auto themes; phone width (390 px) and desktop screenshots of dashboard, bill, outward register and design system. Not yet checked: real printer output, WhatsApp on a phone, two-device sync (needs the backend).
- **Harness:** `23 passed, 0 failed` (domain) · `14 passed, 0 failed (React app)` · `22 passed, 0 failed (billing-platform.html)`.

## v8 · 2026-11-29 · baseline
- Starting point. Received as `Billing Platform (8).html`, stored as `billing-platform.html` and `versions/billing-platform-v8.html`.
- Added `CLAUDE.md`, `TESTING_POLICY.md`, `tests/run.js`, `tests/baseline.json`. No app code changed.
- Harness: `22 passed, 0 failed (billing-platform.html)`.
- Harness sanity check: a copy with crate weight changed to `cr*2.5` and a payment off-by-one failed 10 tests and 42 baseline values, so the harness catches regressions.
- Known pre-existing quirks are listed in `CLAUDE.md`, not fixed.
