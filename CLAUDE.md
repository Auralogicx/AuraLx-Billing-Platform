# Billing Platform — context for Claude

Single-file web app (`billing-platform.html`, ~109 KB, 393 lines, minified-style long lines) for a banana cold-storage / fruit wholesale business in Bangalore: cash bills, customer ledgers, stock, transport, outward dispatch reconciliation, payroll. Vanilla JS, no build step, no libraries. Runs as a claude.ai artifact (shared DB) or as a plain file (localStorage).

## Read this first (token budget rules)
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
