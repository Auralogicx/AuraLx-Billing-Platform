# Change and regression-testing policy

Applies to every change, by a person or by Claude: the React app (v9, `apps/web` + `packages/design-system`) and the v8 reference file `billing-platform.html`. A change is not done until both the existing behaviour and the new behaviour have been tested and the results are recorded.

## The rule
1. **Old functionality must still work.** The full harness (`node tests/run.js`) passes, including the golden baseline, before the change is delivered.
2. **New functionality is proven.** Each feature or bug fix adds at least one test in `tests/run.js` that fails on the old version and passes on the new one.
3. **Nothing ships red.** If any test fails, fix the change, not the test. A test or baseline is changed only when the old behaviour was wrong or the person asked for the behaviour change, and the reason is written in `CHANGELOG.md`.

## Workflow for each change
1. **Before editing**: save the current file as the previous version (`versions/billing-platform-vN.html`) and run `node tests/run.js` on it. It must be green; if not, report that first.
2. **Plan the test**: write down in one line what the new behaviour is and how it will be checked.
3. **Make the change** with small, targeted edits (see the token rules in `CLAUDE.md`).
4. **Add the new test(s)** as `T('...', ...)` in `tests/run.js`. Cover the happy path plus one edge case (empty, zero, negative, wrong role, or old saved data).
5. **Run the full harness** on the new file. Re-run only failing tests while fixing (`--only=word`), then the full suite once at the end.
6. **Cross-check the old version**: run the new tests against the previous version (`node tests/run.js versions/billing-platform-vN.html --only=<new test>`). They should fail there, which proves they test the change.
7. **Baseline**: if the golden baseline changed, decide whether that was intended. Only then run `--update-baseline` and log every changed value in `CHANGELOG.md`.
8. **Manual checklist** (below) for the areas the change touches.
9. **Record**: add a `CHANGELOG.md` entry (version, date, what changed, tests added, baseline changed yes/no, manual checks done). Update `CLAUDE.md` if functions, data fields, storage, or conventions changed.

## Extra rules for risky areas
| Area | Also required |
|---|---|
| Data model or a new `cfg` key | Migration in `mig()` or a `??` default; test that loads *old-shape* data (see the `mig()` test) |
| Storage keys, `sv`, `apply`, backup format | Persistence and backup tests; never rename keys without a migration that reads the old ones |
| Money maths (`calc`, `bal`, `shiftLater`, payments, `recon`) | Assert exact numbers with an edge case (discount, overpayment, edit of an older bill) |
| Roles and access (`R()`, `FULL`, `canEdit`) | Check every role: no login, Super Admin, Admin, Accountant, Sales Person, Driver |
| Anything that renders user text | Use `E()`; the XSS test must stay green |
| Bill layout / formulas | Test with a custom formula column, not only the defaults |

## Manual checklist (things the harness cannot see)
Tick only the items the change could affect, and list them in the changelog entry.
- [ ] New bill: prints on one A4/A5 page, logo shows, `.np` controls hidden in print
- [ ] Dashboard "Print summary" prints only the customer statement
- [ ] Layout at phone width (~375 px) and desktop; no horizontal page scroll
- [ ] Light, dark and auto themes are readable
- [ ] WhatsApp links open with the right number and message
- [ ] Logo upload, backup export and import work in the real claude.ai artifact
- [ ] Two devices: an edit on one appears on the other within ~45 s (shared DB)
- [ ] Login with PIN for each role shows the right menu

## React app (v9)
| Layer | Command | Covers |
|---|---|---|
| Domain | `npm run test:domain` (no browser, ~1 s) | All money maths, rules, roles, backup, reports, and the golden baseline against `tests/baseline.json` |
| UI | `npm run test:ui` (builds, then Playwright) | Real user flows on the production build, XSS, persistence, v8 backup import, every view and theme, phone width |
| Both | `npm test` | Run before delivering any change |

- A logic change adds a test in `apps/web/tests/domain/domain.test.js`. A screen change adds a `T(...)` in `apps/web/tests/ui/run.mjs`. While fixing, use `--only=<word>` for UI tests and `node --test --test-name-pattern=<word> "apps/web/tests/domain/*.test.js"` for domain tests.
- The golden baseline is shared with v8. If a domain change alters it, that is a behaviour change: log it in `CHANGELOG.md` and update `tests/baseline.json` only when intended.
- Design-system changes: run `npm run tokens`, then the full `npm test`, and look at `#/design-system` in light and dark.

## Running the v8 harness
```bash
cd billing-platform
npm i -D playwright && npx playwright install chromium   # first time on a new machine
node tests/run.js                              # everything
node tests/run.js --only=recon,payroll         # subset while fixing
node tests/run.js versions/billing-platform-v8.html   # run against another version
node tests/run.js --update-baseline            # ONLY for an intended, logged behaviour change
```
Exit code is 0 when everything passes, 1 otherwise. Paste the final `N passed, M failed` line into the changelog entry.

## What the harness covers today (v8)
Formula engine, bill maths, save validation and numbering, monthly bill storage, customer balance and ledger, carried-forward balances on edits, bill and customer payments, adjustments, stock and crates, inward purchases and supplier payables, outward reconciliation and approval, custom formula columns, config migration, login and role menus, Sales Person edit window, payroll advances, HTML escaping, reload persistence, backup round trip, render smoke test of every view, chart mode, report, and theme, and a golden baseline scenario of 103 computed values.
