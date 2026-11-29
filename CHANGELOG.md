# Changelog

Each entry: version · date · what changed · tests added · baseline changed (yes/no + values) · manual checks · harness result line.

## v8 · 2026-11-29 · baseline
- Starting point. Received as `Billing Platform (8).html`, stored as `billing-platform.html` and `versions/billing-platform-v8.html`.
- Added `CLAUDE.md`, `TESTING_POLICY.md`, `tests/run.js`, `tests/baseline.json`. No app code changed.
- Harness: `22 passed, 0 failed (billing-platform.html)`.
- Harness sanity check: a copy with crate weight changed to `cr*2.5` and a payment off-by-one failed 10 tests and 42 baseline values, so the harness catches regressions.
- Known pre-existing quirks are listed in `CLAUDE.md`, not fixed.
