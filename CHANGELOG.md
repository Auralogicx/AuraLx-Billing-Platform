# Changelog

Each entry: version · date · what changed · tests added · baseline changed (yes/no + values) · manual checks · harness result line.

## v9.21 · 2026-12-01 · The sign-in is always the first page
- On a copy where nobody can sign in yet, the first page is **first-run setup** (create the administrator: name, optional username, password twice); after that the first page is always the **sign-in screen**, including after a reload or when opening any address directly. Demo copies skip the setup (they have their own sign-ins, or start empty). `createFirstAdmin` works only while no administrator exists.
- Test hook: `localStorage.setup_skip = "1"` skips the setup prompt (the UI test harness sets it, and `setup_force` turns that off for the setup test). While no administrator exists the app has no access control anyway.
- Small text (`<small>`) is now at least 12px everywhere (found by the audit on the demo data).
- **Tests added:** domain (`createFirstAdmin`) and UI (setup, then sign-in on every load). **Baseline changed:** no.

## v9.20 · 2026-12-01 · Demo mode: temporary storage and sample data
- **Demo mode** gives a demo or proof of concept its own **temporary storage**: data is kept in the browser tab (`sessionStorage`, prefix `bbdemo_`) and is gone when the tab closes. It can never touch real data (`bb_` keys in `localStorage`); the store refuses to replace or wipe anything that is not demo storage.
- **Sample data** (`domain/demo.js`): a fictitious "Demo Cold Storage" with 12 customers, 4 products in 3 types, 3 suppliers, 11 purchases and 33 outward entries with their trips (expenses, advances, helpers), about 120 bills with partial payments and wastage, collections, advances, two months of paid salaries, one product low on stock, and entries in every status (approved, pending, mismatch, awaiting returns). It is built with the app's own functions, so every figure reconciles, and it is the same every time (dates relative to today).
- **One login for every role** (Admin, Owner, Accountant, Sales, Driver, Helper; password `demo1234`) with one-click "Demo logins" buttons on the sign-in screen, so each role's screens and own-data limits can be shown.
- **Demo bar** at the top: says the data is temporary, **Load sample data** (replace everything), **Start empty**, **Save a copy** (backup file), **Use real data**. Each destructive action needs a second click.
- **Turning it on:** Settings → Demo mode (switches this browser to demo storage; real data is untouched), or build with `VITE_DEMO=1`, which makes demo mode permanent (no way back to real data). The GitHub Pages workflow now builds this way, so the public site is always a demo with no real data. In demo mode the first visit in each tab loads the sample data.
- **Tests added:** domain (complete, consistent, repeatable, a login for every role) and UI (the whole flow, including that real data keys are untouched); the audit covers the demo bar and the demo sign-in. **Baseline changed:** no.

## v9.19 · 2026-12-01 · Sign-in with username and password
- **New sign-in screen:** username and password (replaces choosing a name and typing a PIN). Show / hide password, Caps Lock warning, the last username remembered, focus in the right field, a clear error under the form (read out by screen readers), "Signing in…" while it checks, and a "Forgot your password?" note (the System Admin sets a new one). The username is not case-sensitive; the same message is shown for an unknown name and a wrong password.
- **Passwords are never stored.** Each person has a random salt and a PBKDF2-SHA-256 hash (120,000 rounds). Older data with a plain PIN still signs in, and the PIN is replaced by a hash at the first successful sign-in.
- **Lock after 5 wrong tries** for 5 minutes, per username, on this device.
- **Temporary passwords:** a System Admin sets a password in Users & Access (and when adding an employee); the person must choose their own before anything else opens. People can change their password themselves on My Pay & Profile (current password required). Rules: at least 6 characters, not the username, not one repeated character.
- **Users & Access** now shows each person's username (editable, unique) and password state (No login / Must change / Password set), with Set password and Remove login. The PIN column is gone from the Employees table.
- Not included (by design): "keep me signed in" and automatic sign-out after inactivity; both are easy to add. The lock is a client-side safeguard; the .NET service must enforce lockout and hashing itself (see the API contract).
- **Tests added:** domain (hashing, rules, sign-in, lockout, upgrade, change password) and UI (the screen, lockout, temporary password flow); the audit covers the sign-in screen. **Baseline changed:** no.

## v9.18 · 2026-12-01 · Users, roles and permissions
- **Six roles** replace the old five: **System Admin** (everything, and user management), **Proprietary** (dashboards, reports, all transactions, employees and salaries, billing, sales and inventory), **Accountant** (dashboards, bills and sales details, reports, stock, inward and outward, customer ledgers), **Sales Representative** (their own dashboard, bills for the route, their own ledgers, and their own outward entries and trips), **Driver** and **Labour/Helper** (their own pay and profile). Saved data is migrated: Super Admin → System Admin, Admin → Proprietary, Sales Person → Sales Representative.
- **Own-data control:** a role with "own data" (Sales Representative, Driver, Labour/Helper) sees only its own bills, the customers on those bills, outward entries where they are the sales representative, and trips they were on. This applies to the dashboard and chart, bills, customers, reports, outward register and sales & transport. Real data is never copied for writing.
- **Users & Access** (new menu item): System Admin sees every person with their role, a login on/off switch (switched-off logins cannot sign in; the last System Admin cannot be switched off), PIN reset, and the extra screens they have. **Role matrix:** the System Admin ticks which screens each role can open and whether it sees all data or only its own; reset to defaults. Settings and Users stay with the System Admin.
- **Extra access:** a System Admin, Proprietary or Accountant can give a Driver or Labour/Helper (the System Admin: anyone) extra screens, limited to screens the grantor has. The person still sees only their own data.
- **My Pay & Profile** (new screen for everyone who is signed in): advance taken this month with the list of advances, what will be recovered from salary, net salary, the advance balance, **month-by-month history** (salary, advance brought forward, taken, recovered, credited and the date credited, advance balance), and the profile and employment details (role, designation, phone, date of joining, masked ID, address, salary). The same history table is in the payroll ledger for managers. New employee field: date of joining.
- Approving, reopening and deleting outward entries is limited to the System Admin, Proprietary and Accountant; Sales Representatives can enter returns on their own entries.
- Fixed while testing: the sign-in screen crashed when login was on and nobody was signed in (the menu was empty).
- **Tests added:** domain (menus for each role, scope, role changes, grants, migration, salary history) and UI (a menu for each role, own-data scope, My pay, users and access); the audit covers Users and My pay. **Baseline changed:** no.

## v9.17 · 2026-12-01 · Settings → Forms: configurable forms
- **New Settings tab "Forms"** (`#/settings/forms`). Pick a form and change it without code: **inward stock, outward invoice, employee, transport details (inward and outward)** and the **new bill sheet** (its existing header / column / totals editors are included).
  - **Labels, help text and placeholders** of every field; **show or hide** a field (fields the app needs are protected); mark fields **required** (checked on save with a clear message).
  - **Sections:** add, rename (an empty name shows no heading), reorder and delete sections; move fields between sections; reorder fields. The transport form's advances and summary blocks can be renamed and moved.
  - **Custom fields:** text, number, date, date and time, choice (drop-down with your choices), tick box, long text and **calculated** (a formula over the form's number fields, validated like Settings → Formulas, recalculated live in the form and saved with the record). Default value and unit are optional. Values are saved on the record (`x`), included in backups, and can be shown as a **column in the register** (inward register, outward register, employees table, trip tables).
  - **Preview** of the form, **Reset to default** per form. Nothing is stored for a form until it is changed, and the built-in logic is untouched because built-in fields keep their ids and input names.
- **How it is built:** `domain/forms.js` (built-in definitions in `FORM_DEFS`, `resolveForm`, editing functions, `extrasFrom`, `requiredError`; pure and tested), `components/ConfiguredForm.jsx` (one renderer used by all four forms), `pages/SettingsForms.jsx` (editor). Settings has three tabs: General, Forms, Formulas.
- **Tests added:** domain (layout, relabel / hide / protect, sections and fields, custom values, calculated fields, required, register columns) and UI (the whole flow, and the form following the configuration); the audit covers the Forms tab. **Baseline changed:** no.

## v9.16 · 2026-12-01 · Tiles, configurable formulas, phone and iPad, performance
- **Inventory tiles use the Sales tile design:** the same card, hover highlight and "View … ›" link (Stock by product type, Inward, Outward, Payable), with the same fold ("Product type details", collapsed by default, each tile independent, remembered). The fold is always there, so it can be opened even with one or two product types; opened, it lists every product type. The list-tile component from v9.13 to v9.15 is removed.
- **Smaller tiles on both dashboards:** less padding, tighter line spacing and gaps (about 15% shorter).
- **Settings → Formulas (new tab, `#/settings/formulas`):** 13 business formulas are now configurable and used everywhere: available stock, purchase total and balance, supplier payable, trip expenses and cash balance, outward damage / expected crates / expected weight / expected cash, advance recovered from salary, net pay, customer balance; plus the bill column and total formulas. Each shows its names, an example result, a "Changed" badge and Reset. Invalid formulas (unknown name, bad brackets, missing operator, unknown function) are refused with the reason, and an invalid saved formula falls back to the default, so a bad edit cannot break a screen. Formulas accept + - * / ( ), min(a, b), max(a, b) and abs(a). Stored in `cfg.formulas` (only the ones you change). Defaults reproduce the old behaviour exactly (golden baseline unchanged).
- **Phones (iPhone and Android):** the menu is a bottom bar within thumb reach (icon over label, 44px+, safe-area aware), dialogs open as bottom sheets, toasts sit above the bar, number fields open the decimal keypad, no double-tap zoom delay or grey tap flash, no pull-to-refresh bounce. **iPad:** portrait uses the top menu strip and two tile columns, landscape the side menu; comfortable gutters and card padding on touch. **Install:** manifest, icon and Apple web-app tags, so it can be added to the home screen and opens full screen.
- **Performance:** formulas are tokenised once and cached; the Sales and Inventory dashboard numbers are computed once per save, not on every render. Measured with 3,200 bills, 300 customers and 500 purchases (`node apps/web/tests/ui/perf.mjs`): every screen opens in under 250 ms and a save re-renders in under 80 ms.
- **Tests added:** domain (formula validation and overrides, every formula wired), UI (Formulas tab, Sales-style inventory tiles with hover, mobile layout). **Baseline changed:** no.

## v9.15 · 2026-12-01 · Inventory tiles behave like the Sales tiles
- The four Inventory tiles are the same width and height, show **3 product types**, and open with **"Show all n product types"** (chevron toggle, same look as the Sales tile fold). Each tile opens and closes on its own and the choice is remembered per tile (`inv_tiles`); collapsed by default.
- Equal-size tiles: one-line label and caption, two-line meta, fixed trend slot, fixed row height. "Outward (sold) this month" is now "Outward this month". The Stock by product type tile shows the total available kg as its headline.
- **Tests changed:** UI test checks equal sizes, three rows, independent expand and remembered state. **Baseline changed:** no.

## v9.14 · 2026-12-01 · Inventory tiles by product type
- **Inward this month**, **Outward (sold) this month** and **Payable to suppliers** are now list tiles like Stock by product type: the headline total (with trend) and one row per product type, the same types in the same order on every tile, six shown and "Show all n types" to open the rest. Each tile expands on its own. Inward rows show kg, crates and purchase value; outward rows show net kg and wastage; payable rows show the amount owed.
- **Payable by type:** a supplier's balance is shared across the types they supplied in proportion to what was left unpaid on each purchase, so the types add up to the total payable (`typeBreakdown`). `ListTile` gained `value` and `trend`.
- **Tests added:** domain (`typeBreakdown`) and UI (all tiles list the types, expand independently).
- **Baseline changed:** no.

## v9.13 · 2026-12-01 · Inventory dashboard: stock by product type and alert levels
- Removed the **Empty crates in store** and **Outward entries** tiles from the Inventory dashboard.
- New **Stock by product type** tile (design-system `ListTile`): available kg per product type (products without a type are grouped as Other), worst first, 6 shown and "Show all n types" to see the rest. Types that are low, out of stock or negative are flagged, with the products below their alert level named under them.
- **Alert level per product:** new "Alert below kg" column in Stock → Overview (`product.low`, empty = no alert). A type is low when any product is below its own level, or the type total is below the sum of its products' levels. The alert card and the stock-by-product table show the same flags.
- Removed the **Stock on hand** tile; the Stock by product type tile now shows "As of <date>".
- **Tests added:** domain (`stockByType`) and UI (six visible, expand, low flag, threshold saved).
- **Baseline changed:** no.

## v9.12 · 2026-12-01 · Inventory dashboard
- **Dashboard toggle:** a Sales / Inventory switch at the top of the dashboard (remembered in this browser). Sales is unchanged.
- **Inventory dashboard:** tiles for stock on hand, inward this month (kg, crates, purchase value, trend vs last month), outward (sold) this month with wastage, payable to suppliers, empty crates in store and outward entries by status; an alert card for negative or out-of-stock products; stock by product with a level bar; last 14 days inward vs outward; supplier payables; trips this month (expenses, overspent trips). Numbers come from the pure `inventorySummary` (domain/inventory.js).
- **Tests added:** domain (`inventorySummary`), UI (toggle, remembered choice, tiles); the audit now also covers the Inventory view.
- **Baseline changed:** no.

## v9.11 · 2026-12-01 · Trip details, outward invoice, registers, advances and wastage
- **Transport details (inward stock and outward invoice)** now have four sections: 1 Vehicle details (vehicle type and number, departed and arrival date and time, driver, sales representative, helpers (add as many as needed), trip expense cash with the note "Cash in Hand for Trip Expenses"); 2 Transport / trip expenses (fuel, toll, loading and unloading, driver bata, food allowance, other, comments); 3 Employee advance payment during the trip (collapsed; employee picked from the people in section 1, amount, date and time defaulting to now, comments); 4 Trip expense summary (cash, each expense, balance shown as + or −, advances given). Old trips (food, fuel, bata, driver and sales advance) still display and count.
- **Outward invoice:** the old vehicle number, sales person, driver and cash-in-hand fields are removed (they come from the transport details). The duplicate "Outward dispatch" section on the Outward tab is removed. Deleting an entry also deletes its trip.
- **Registers:** the inward and outward registers show the trip columns (vehicle, driver, sales rep., helpers, departed, arrived, trip cash, expenses, cash balance, advances) and have from / to date and route filters (outward also keeps the status filter).
- **Employee advances:** tracked month to month. Payroll shows advance brought forward, advances this month, recovered from salary, balance carried forward and net pay. "Pay salary" recovers the advance (up to the monthly salary, or a typed amount); the rest carries to the next month; paid months can be undone. Recoveries are stored as `eadv` records with `kind: 'recovery'`.
- **New bill:** the item starts empty (choose from the list). New **Wastage (kg)** column (added to saved layouts by migration, after Net Wt). Wastage on bills is added to the Damage of the linked outward entry, and the reconciliation's expected sold weight uses damage + wastage.
- **Tests added:** domain (trip summary, advance carry-over and recovery, wastage and damage, register filters) and UI (outward form, inward trip, outward register and wastage, payroll recovery); the accessibility audit opens the advance section.
- **Baseline changed:** no.

## v9.10 · 2026-11-30 · Responsive and accessibility audit and fixes
- **Audit** (axe-core plus layout, tap-target and text-size checks on every screen at 320, 375, 414, 768, 1024, 1440 and 1920px, light and dark, with touch emulation). Layout was already sound (no horizontal page scroll, nothing off-screen). Findings and fixes:
  - **Touch:** controls were 28 to 37px tall; on touch devices they are now 44px (buttons, menu items, tabs, switches, fold toggles, inputs, selects, the paper bill's fields). The tile "View report" link was 17px tall (below the 24px WCAG minimum), now at least 28px (44px on touch). Form text is 16px on touch (iOS no longer zooms into fields).
  - **Text size:** nothing below 12px (was 10 to 11px in table headers, section labels, badges and bill labels).
  - **Scaling:** sizes, spacing, radii and control heights are now rem (identical at the default font size), so they follow the browser's font-size setting.
  - **Contrast:** hints and captions were 2.6 : 1 on white (now 4.6); success and warning text on their tinted badges were below 4.5 (darker greens and ambers); dark hint text raised for the lighter cards. The checker cannot test text on gradients, so a token test now covers every text colour on every surface, both themes.
  - **Keyboard and screen readers:** skip link; unique page title per screen and an announcement on navigation; tables that scroll can be focused and scrolled with the keyboard; tabs support arrow keys, Home and End and link to their panels; dialogs label themselves, trap Tab and return focus to the button that opened them; empty table headers are named and header cells have `scope`.
  - **Structure:** heading levels no longer skip (cards are `h2`, sub-sections `h3`); sidebar-style `aside` elements inside `main` replaced.
  - **Other:** safe-area padding on the title band, menu strip and page for notched phones; content is centred on very wide screens; `theme-color` for the mobile browser bar; visible focus ring on inputs.
- **Tests added:** token tests (AA on every surface, rem and 12px minimum); a responsive and accessibility audit (`apps/web/tests/ui/audit.mjs`, run by `npm run test:ui`).
- **Baseline changed:** no.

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
