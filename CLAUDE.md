# Billing Platform — context for Claude

Billing app for a banana cold-storage / fruit wholesale business in Bangalore: cash bills, customer ledgers, stock, transport, outward dispatch reconciliation, payroll.

**Two versions live in this repo:**
- **v9 (current): React app** in `apps/web` plus the design system in `packages/design-system` (npm workspaces, Vite). New work goes here. See "React app (v9)" below.
- **v8 (reference): `billing-platform.html`**, the single-file vanilla JS app. It is frozen as the behavioural reference. Its sections further down ("File layout" to "Regenerate the symbol map") describe v8 only.

## Development rules (project standards)
1. **Frontend:** use ReactJS, NodeJS and HTML as required.
2. **Backend API:** .NET and C#.
3. **API style:** follow REST conventions (resource-based URLs, standard HTTP verbs and status codes).
4. **Reusable and configurable:** build shared components, helpers and configuration-driven behaviour; avoid hard-coded, one-off logic.
5. **Architecture:** always follow a microservice architecture.
6. **Design system:** use the Figma design system (its components and tokens) across the whole application or tool.
7. ~~**Existing functionality:**~~ *(On hold: ignore this rule until the user re-enables it.)* Do not change or retest existing functionality unless the prompt asks to enhance or update it. If a change might affect existing behaviour, **ask for confirmation first**.
8. **Test suite:** keep the test suite up to date for current and new functionality, and run it whenever functionality is added or updated.
9. **Credit usage:** propose new rules here as needed to reduce token/credit usage, and **ask for confirmation** before adding them.

> Status: rules 1, 3, 4, 6 and 8 are applied in v9. Rules 2 and 5 (.NET microservices) are prepared but not built: the frontend talks to storage only through `apps/web/src/data/adapters.js`, and `docs/api-contract.md` defines the REST contract for the services.

## React app (v9): read this first
- **Commands:** `npm run dev` · `npm run build` · `npm test` (= `test:domain` + `test:ui`) · `npm run test:domain` (fast, no browser) · `node apps/web/tests/ui/run.mjs --only=<word>` · `npm run tokens` after editing tokens · `npm run test:legacy` (v8 harness).
- **Layers:** `apps/web/src/domain/` = pure business logic ported 1:1 from v8 (no React, no DOM). `data/` = store + storage adapters. `app/` = shell, routing, context. `pages/` and `components/` = UI built only from `@auralx/design-system`.
- **Domain contract:** mutating functions take `(D, U?, …)` and return `{ error }` or `{ ok, keys, message }`. `keys` are the storage keys to persist (`'cfg'`, `'cust'`, `'bills-YYYY-MM'` …). In pages, call `run(result)` from `useApp()` (it toasts and commits) or `commit(keys)` from `useStore()`.
- **v8 → v9 names:** `nb/nr`→`newBill/newRow` · `lrows`→`ledgerRows` · `savePay`→`receiveBillPayment` · `addDP`→`addCustomerPayment` · `addP`→`addLedgerPayment` · `addI`→`addInward` · `addSP`→`addSupplierPayment` · `fp`→`findOrCreateProduct` · `addO/saveRet/appr`→`addOutward/saveReturns/approveOutward` · `skey/ost`→`statusKey/statusBadges` · `emAdv/adv/emBata`→`employeeAdvances/advanceTotal/tripBata` · `LK/FULL/lastSA`→`loginRequired/hasFullAccess/isLastSuperAdmin` · `apply/expB/impB`→`applySnapshot/exportBackup/importBackup` · `useDisc`→`applyBalanceAsDiscount`. Same names: `ev calc bal crOut stk sold sbal shiftLater saveBill recon prevColl bkt series repRange mig canEdit`.
- **Find code:** `Grep` for the domain function name in `apps/web/src/domain/`. Page per view: `pages/<View>.jsx`. View keys, URL paths and menu groups are in `app/routes.js`. Hash routes: `#/dashboard`, `#/new-bill`, `#/stock/inward`, `#/reports/out` …
- **Storage and backup are unchanged from v8**: same `bb_` keys, `bills-YYYY-MM` partitions and backup `{app,v:1,data}`. The CORE ids, `shiftLater` and the `ev` parser rules below apply to v9 too.
- **v9 change to v8 behaviour:** `saveStamp` makes bill save times strictly increasing, so same-millisecond saves keep their order.
- **Theme Studio** (`#/design-system`, `pages/DesignSystem.jsx`) edits design tokens live. Overrides are stored in `cfg.theme` = `{global, light, dark}` maps of dotted token path → value, applied by `overridesToCss` (`packages/design-system/src/theme.js`, pure and tested) in one `<style id="theme-overrides">`. Component CSS reads `--component-*` tokens. To add a themeable component: add tokens in `tokens.json` (shape under `global.component`, colours under `light/dark.component`), read them in `components.css`, run `npm run tokens`. Never write theme text into CSS without `safeOverrides`/`isSafeValue`.
- **Dashboard** (`pages/Dashboard.jsx`): KPI tiles use `StatCard` (`trend`, `progress`, `split`); each tile's split folds under "Collection details" (`localStorage.dash_tiles`, collapsed by default). `CustomerStatement` is search-first: minimised until a name or phone is typed (`#statement-search`; no match shows "Data not found…"; `focusCustomer` from "Pay"/reports fills the search). The sections below are collapsible `Card`s (`section()` helper, `localStorage.dash_sections`, collapsed by default). UI tests that touch one of them must `expand(p, '<card id>')` first (`dash-chart`, `dash-whatsapp`, `dash-stats`, `dash-collect`).
- **Page background:** `body` uses a fixed gradient from `component.canvas.*` (light grey in light, dark grey in dark). Cards (`.ds-card`) use `component.card.from/to/angle`: flat white in light, a medium dark grey gradient in dark. The dark theme is all charcoal greys (chrome darkest, page, cards lightest); do not set flat backgrounds on page-level wrappers or they will show as a rectangle on the gradient.
- **Chrome:** the title band (`.ds-topbar`) and left menu (`.ds-sidebar`) are dark grey gradients driven by `component.topbar.*`, `component.sidebar.*`, `component.nav.*` tokens and the `color.charcoal` scale (same look in light and dark themes). In the dark theme the menu is flat (equal from/to, shine 0%). Each has a slim diagonal shine layer (`shine*` tokens; strength 0% turns it off). Controls placed on the band are restyled by the `.ds-topbar .ds-btn...` / `.ds-seg` rules in `components.css`; a new control there needs a rule too.
- **Responsive and accessibility** standards are enforced by `apps/web/tests/ui/audit.mjs` (layout at 320 to 1920px, 44px touch targets, 16px touch form text, 12px minimum text, axe-core) and by the token tests (AA contrast on every surface, rem units). Use the shared control sizes and semantic tokens, give icon-only buttons a `label`, use `h2` for cards and `h3` below, and do not add `<aside>` inside `<main>`. See the design-system README table.
- **Demo mode:** `data/adapters.js` `demoAdapter()` stores in `sessionStorage` (`bbdemo_`); chosen in Settings (`localStorage.mode_pref`) or forced by `VITE_DEMO=1`. `store.loadDemo` / `store.emptyDemo` work only on a demo adapter. Sample data comes from `demoData()` / `demoSnapshot()` in `domain/demo.js`, built with the real domain functions, so after changing a domain rule run the demo test (it throws if a step is rejected). Never write real or personal data into the demo set: names are fictitious.
- **First page:** always the sign-in; on a copy with no administrator it is `pages/Setup.jsx` (`createFirstAdmin`). UI tests skip setup via `localStorage.setup_skip`, which is honoured **only in test builds** (`npm run build:test`, mode `test`, `apps/web/.env.test` sets `VITE_ALLOW_SETUP_SKIP=1`). A normal or demo build ignores the flag. Run the UI tests after `npm run build:test`, not `npm run build`.
- **Sign-in:** username + password (`domain/auth.js`: `login`, `setPassword`, `changeOwnPassword`, `setUsername`, `passwordProblem`). Never store or compare a plain password: use `setPassword` (salted PBKDF2 hash in `employee.pwh`/`salt`; `mustChange` forces a new one at next sign-in). `hasCredential(e)` means "can sign in". The screen is `pages/Login.jsx`; `components/ChangePassword.jsx` is used for the forced change and on My Pay & Profile.
- **Roles and access:** six roles (`ROLES` in `domain/access.js`): System Admin, Proprietary, Accountant, Sales Representative, Driver, Labour/Helper. Each has screens and a data scope (`DEFAULT_ROLES`, overridable in `cfg.roles` by a System Admin); a person can have extra screens in `employee.grant`. Use `can(D, U, view)`, `allowedViews`, `dataScope`, `hasFullAccess` (System Admin / Proprietary / no login yet), `canApprove`, `canEdit`; never compare role names in pages. Old role names are migrated in `applySnapshot` (`normRole`). **Own data:** read lists and totals from `useScoped().view` (a read-only copy for scope 'own'), write through the real `D`. A new screen needs a `PERMS` entry, a `VIEWS` entry in `app/routes.js` and a check in the page's data source. `MyPay` shows only the signed-in person (`myPaySummary`, `salaryHistory`).
- **Configurable forms:** four forms (inward, outward, employee, trip) are drawn by `components/ConfiguredForm.jsx` from `resolveForm(cfg, formId)` (built-in `FORM_DEFS` in `domain/forms.js` merged with `cfg.forms[formId]`). Built-in fields keep their ids and input names, so the domain functions read the same keys; custom fields post as `x_<id>` and are saved on the record as `x` by `extrasFrom` (called in `addInward`, `addOutward`, `addEmployee`, `tripFromForm(dir, v, cfg)`). Pages call `requiredError(cfg, formId, values)` before saving. To make another form configurable: add it to `FORM_DEFS`, render it with `<ConfiguredForm formId=…>`, call `extrasFrom` where the record is built, and add `customColumns(cfg, formId)` to its list. Do not hard-code a field's label or order in a configured form.
- **Formulas:** business calculations are not hard-coded. `domain/formulas.js` lists them (id, group, variables, default, sample); `calcFormula(cfg, id, vars)` evaluates the override in `cfg.formulas` or the default, and `validateFormula`/`setFormula` guard edits (Settings → Formulas, `pages/SettingsFormulas.jsx`). To make a new calculation configurable: add it to `FORMULAS` and call `calcFormula` where it is computed (functions without `D` take an optional `cfg`). Bill column/total formulas stay in `cfg.cols/foot` and are editable in the same tab.
- **Phones and iPad:** at 600px and below the menu is a fixed bottom bar (`responsive.css`); do not put fixed UI at the bottom of the screen without allowing for it (`5.5rem` page padding, toasts lifted).
- **Inventory dashboard:** `pages/Dashboard.jsx` exports a wrapper with a Sales / Inventory toggle (`localStorage.dash_view`); the inventory side is `pages/InventoryDashboard.jsx` fed by `inventorySummary` in `domain/inventory.js`. Products have an optional alert level `low` (kg); `stockByType` groups by product type and flags low / out / negative; the tiles are the same `StatCard` as Sales (split = one row per product type, folded under "Product type details").
- **Trips, advances, wastage:** a trip record (`D.trip`) is `{vtype, vno, driver, sales, helpers[], dep, arr, cash, fuel, toll, load, bata, food, misc, comments, advs[{emp, amt, at, note}], link}`; build it with `tripFromForm`, edit it in the controlled `TripFields` (state from `blankTrip()`). Outward entries take their vehicle, sales person and driver from the linked trip (`addOutward(D, U, f, trip)`). Employee advances carry over until a salary payment recovers them (`advanceAccount`, `paySalary`; recovery = `eadv` record with `kind:'recovery'`). The bill column `wst` (Wastage kg) is added to the linked outward entry's damage in `recon` (`dmgTotal`).
- **UI rules:** no raw colours or new `ds-` overrides in the app. Add tokens or variants in the design system. React escapes text, so never use `dangerouslySetInnerHTML` with data. Tables use `DataTable` with `num: true` for numbers. Deletes use `ConfirmButton`. Labels come from `L(key)` (`cfg.lbl` overrides).
- **Tests:** `npm run test:domain` must stay green, and so must the golden baseline in `apps/web/tests/domain/domain.test.js`, which reads `tests/baseline.json`. Every new feature or fix adds a domain test and, if it has UI, a `T(...)` in `apps/web/tests/ui/run.mjs`.

## v8 single-file reference: token budget rules
- **Do not Read the whole HTML.** It is ~27k tokens and many lines are 2–5 KB. Use this file, then `Grep -n` for the symbol, then `Read` with `offset`/`limit` of 1–3 lines.
- Line numbers below are for v8 and drift after edits. Trust the **symbol name**; regenerate the map with the command at the bottom when it is stale.
- Edit with `Edit` and a short unique `old_string` (a symbol plus a few chars). Never re-type a whole line.
- Don't reason through maths by hand: run `node tests/run.js --only=<word>` and read the result.
- Follow `TESTING_POLICY.md` for every change. Log each change in `CHANGELOG.md`.

## File layout
| Lines | What |
|---|---|
| 1–77 | `<style>`: CSS tokens on `:root` (light) + dark under `prefers-color-scheme` and `[data-theme=dark]`; print rules (`.np` = hidden on print, `body.pr-sum` = statement print) |
| 78 | Shell: `#top` header, `#nav`, `#app` (main), `#t` toast |
| 80–122 | Core: state, helpers, icons, labels, default config, storage, boot, formula engine, `calc`, router `R()` |
| 124–157 | New bill sheet, customer side panel, save / edit / delete bill |
| 158–228 | Dashboard: KPI tiles, sales chart (SVG), customer statement + partial payment, WhatsApp reminders |
| 229–242 | Bills list, receive payment on a bill, CSV export |
| 243–251 | Customers table + ledger |
| 252–282 | Stock: overview, inward purchase + suppliers, outward/sales ledger |
| 283–300 | Transport trips; restricted "Sales & transport" view |
| 301–322 | Employees, roles/login, payroll, advances |
| 323–330 | Backup / restore / multi-device sync |
| 331–346 | Tile reports (today/week/month) and outstanding report |
| 347–375 | Outward register: start-of-day dispatch, end-of-day returns, reconciliation, approval |
| 376–391 | Settings: labels, company, routes, chart, bill-layout editor |
| 392 | `boot()` |

## Data model (`D`, line 80)
All collections are arrays of plain objects; ids from `uid()` (7 random chars).
- `cfg` — `{co:{name,addr,mob,title,logo,own,sub}, pre, next, routes:[{id,name,color}], hdr[], cols[], foot[], lbl{}, chart{}, tol, ctol}`
  - `hdr/cols/foot` = bill layout. Field `{id,label,t,f?}`. `t`: hdr `txt|date|cust`; cols `prod|num|txt|f`; foot `in|f`. `f` = formula.
  - Default cols: `item cr gw lw(=cr*2) nw(=gw-lw) rt am(=nw*rt)`. Foot: `tot(=sum(am)) disc old gt(=tot+old-disc) paid bal(=gt-paid) tc(=sum(cr)) rc cb(=tc-rc)`.
- `bills` — `{id,no,date,cust,out,h{},rows[{item,cr,gw,lw,nw,rt,am}],f{tot,disc,old,gt,paid,bal,...},kg,cr,amt,billed,paid,bal,disc,t,by,pl[]}`. `billed = gt-old` (this bill only); `out` = outward entry id or `'store'`; `pl` = later payments on the bill `{d,at,amt,by,note}`.
- `cust` `{id,name,mob,open,due}` · `pay` `{id,date,cust,amt,note}` (note containing "adjustment" ⇒ `isAdj`, excluded from collection totals)
- `prod` `{id,name,type}` · `inw` (purchases) `{id,date,prod,kg,cr,sup,rate,total,paid,route}` · `sup` `{id,name,phone,addr}` · `spay` `{id,date,sup,amt,note}`
- `trip` `{id,dir:'in'|'out',date,link,vtype,vno,driver,sales,dep,arr,food,fuel,bata,dadv,sadv,ref}`
- `emp` `{id,name,phone,idt,idn,addr,role,desig,annual,monthly,pin}` · `eadv` `{id,emp,date,amt,note}`
- `out` (outward entries) `{id,no:'OUT-001',date,prod,vno,sales,route,driver,lc,lg,cih,note,by, rc,rg,dmg,ccol,cret,cex,rcom,rdone,rby,rt, ap{by,at,variance,sc,sg,dc,dg,col,dm}}`
- `day` — declared, unused.

## Storage (`sv` 97, `boot` 98, `apply` 325, `sync` 326)
- `sv(k)` writes one collection. Bills are partitioned by month: `sv('bills','YYYY-MM')` → key `bills-YYYY-MM`. **Always call `sv` for every collection/month you change** (an edited bill that moves month needs both months).
- Backend: `claude.use('db')` → collection `kv`, doc id = key, field `v` = JSON string. Fallback: `localStorage['bb_'+key]`. `RS` caches the last JSON per key for change detection.
- `sync()` re-reads the DB every 45 s / on focus, skipped while on the bill view or while an input is focused.
- Theme in `localStorage.theme_pref`; logged-in user id in `sessionStorage.bbu`.
- Backup JSON: `{app:'billing-platform',v:1,data:{cfg,cust,...,'bills-YYYY-MM':[...]}}` (`expB`, `impB`; import merges bills by id, replaces other collections).

## Key functions (symbol → line)
- **Helpers**: `$ $$ uid` 81 · `fm` (en-IN number) `ld` (local YYYY-MM-DD) 82 · `E` (HTML escape) 83 · `ic` 85 · `LB(k)` label with user override 90 · `toast` 96 · `cf(el,fn)` two-click confirm 115 · `gv(id)` input value 263 · `fi` labelled input 263
- **Render**: `R()` 119 re-renders top bar, nav (by role) and the `V` view; view functions `dash bill bills cust stock emp set rs report outReg`. `go(v)` 114. Everything is string templates + inline `onclick`; full re-render on most changes.
- **Formula/maths**: `ev(f,sc,sum)` 105 safe parser (`+ - * / ( )`, ids, `sum(id)`, ÷0→0, rounded 2dp) · `calc(b)` 110 runs cols then foot formulas, sets `kg cr amt billed paid bal disc` · `bal(c)` 103 customer balance = open + Σ(billed−paid) − Σpay
- **Bill**: `nb nr` 104 · `hs` 125 input binding via `data-s` path · `upd` 127 refreshes `data-o` outputs without full render · `oo` 131 outward-entry picker · `csum` 141 side summary · `addC` 148 · `saveBill(pr)` 149 validate → `shiftLater` → save → bump `cfg.next` · `eb(id,pr)` 156 edit/print · `db_` 157 delete · `useDisc` 194
- **Balances carried forward**: `shiftLater(cid,b0,d)` 232 adds `d` to `f.old/gt/bal` of the customer's later bills. Used by `saveBill` (edit) and `savePay`.
- **Payments**: `savePay(id)` 233 (bill-level, capped at due) · `addDP(id)` 200 (dashboard, customer-level) · `addP` 248 (ledger) · `lrows(c)` 198 ledger rows with running balance
- **Dashboard**: `prevColl(f,e)` 159 · `bkt(f,e,l)` 167 bucket totals · `series` 168 · `bars` 174 SVG · `legend` 182 · `chartMeta` 185 trend % · `dsum` 202 statement · `rem` 225 WhatsApp reminders · `wa(n,x)` 224
- **Stock**: `stk(p)` 161 = Σinward kg − Σsold nw · `sold pin` 255 · `crOut(c)` 162 crates out · `sbal(s)` 254 supplier payable · `addI` 272 · `addSP` 277 · `fp(nm,ty)` 351 find-or-create product
- **Transport**: `TF` 284 field list · `tripFields gt addT tripTable tpc` 287–297
- **Outward register**: `onum` 350 · `addO` 355 · `saveRet` 356 · `recon(o)` 352 (crates exact, weight within `TOL()` default 2 kg, cash within `CTOL()` default ₹0) · `skey/ost` 353–354 status · `appr` 357 (mismatch requires comment) · `opanel` 358
- **Access**: `ROLES` 302 · `LK()` 303 login on once any Super Admin has a PIN · `FULL()` Admin/Super Admin · `canEdit(b)` 231 (Sales Person: own bill, same day, entry not approved) · `lastSA` 310 · `login lg` 306–307 · nav tabs per role in `R()` 120 (Accountant: reg, rs; Sales Person: bill, bills, rs; Driver: rs)
- **Payroll**: `emAdv` 304 (trip advances matched by name via `nk`, plus `eadv`) · `adv emBata` 305 · `ee` 311
- **Settings**: `set` 386 · `ed(l,types)` 383 layout editor · `cs_ mv rm addF` 380–382 · `routeCard rtN rtMv rtDel rtAdd` 191–192 · `chartCard setC setN` 188–189 · `lblCard setL` 377–378 (`LD` 89 = default labels, `LG` 376 = groups) · `logo` 385 · `mig()` 193 config migrations
- **Reports**: `rep(k)` 332 · `repRange` 333 · `report` 337 · `outRep` 344 · `expR dlf` 334–335 · `exp` 240

## UI state globals
`V` view · `B` bill being edited · `U` logged-in employee · `TH` theme · `CH` chart d/w/m · `CM` chart mode route/recv · `Q` bills search · `LC` ledger customer · `DC` dashboard customer · `SC CSO` bill side panel · `RPB` bill receiving payment · `SK` stock tab · `LS` supplier · `LP` product · `EM` payroll month · `LE` employee · `RP` report · `RO OSF ODF` outward panel/filters · `LN` mobile flag.

## Conventions
- Money and kg rounded with `Math.round(x*100)/100`; display with `fm`. Dates are local `YYYY-MM-DD` strings compared as strings.
- **Every user string into HTML goes through `E()`.** Ids inside `onclick="...'${id}'..."` are trusted (uid).
- Labels on buttons/menus use `LB(key)`; a new button label needs a `LD` entry and a slot in `LG`.
- New config keys must have a default/migration in `mig()` (or `??` fallback) so old saved data keeps working.
- Locale is `en-IN`, currency ₹, WhatsApp numbers get `91` prefix.

## Do not touch without a test and a migration
- `CORE` ids (line 91: `no date cust due item cr nw am tot disc old gt paid bal`) — `calc`, `bal`, reports and recon depend on them (recon also reads `gw`).
- Storage keys (`bb_` prefix, `kv` collection, `bills-YYYY-MM` partitions, backup `v:1`). Changing them loses existing customer data.
- `shiftLater` / `billed = gt-old` logic: carried-forward balances on later bills.
- `ev()` must stay a parser; never replace with `eval`/`Function`.
- Role gating in `R()`, `canEdit`, `lastSA`.

## Known quirks (pre-existing, v8)
- `db_` (delete bill) does not call `shiftLater`, so later bills of that customer keep a stale printed "Old Balance" (`bal()` itself stays correct).
- `exp()` (Bills → Export CSV) calls `claude.use('downloads')` without try/catch, so it fails outside claude.ai (`expR`/`expB` fall back to a Blob link).
- Crate weight is hard-coded in the `lw` formula (`cr*2`), editable in Settings.
- PINs are stored in plain text in the shared DB.
- `D.day` and `T.day` ('Daily book') exist but have no view.

## Testing
`node tests/run.js` (Playwright + Chromium) runs 21 behaviour tests plus a golden baseline (`tests/baseline.json`). See `TESTING_POLICY.md`.

## Regenerate the symbol → line map
```bash
grep -noE "(^|[;,}])(async )?function [A-Za-z_$]+|(^|[;,}])(const|let) [A-Za-z_$]+ ?=" billing-platform.html | sed -E 's/:[;,}]?/:/; s/(async )?function //; s/(const|let) //; s/ ?=$//' | awk -F: '{a[$1]=a[$1]" "$2} END{for(k in a)print k":"a[k]}' | sort -n
```
