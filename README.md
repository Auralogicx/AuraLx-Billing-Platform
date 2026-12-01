# AuraLx Billing Platform

Billing, customer ledgers, stock, outward dispatch reconciliation and payroll for a fruit wholesale / cold-storage business.

| Path | What |
|---|---|
| `apps/web` | The React app (Vite) |
| `packages/design-system` | Design tokens (Figma / Tokens Studio), CSS and React components. See its README |
| `/#/design-system` (in the running app) | Theme Studio: view and edit colours, shades, tokens and components live |
| `docs/api-contract.md` | REST contract for the planned .NET backend |
| `billing-platform.html` | Previous single-file version (v8), kept as the reference |

## Run

Requires Node 18 or later.

```bash
npm install
npx playwright install chromium   # first time only, for the UI tests
npm run dev                       # http://localhost:5173
npm run build                     # production build in apps/web/dist (static files, host anywhere)
npm test                          # domain tests + UI tests
```

Data is stored in the browser (localStorage) until a backend is configured: build with `VITE_API_BASE_URL=https://…` to use the REST store service. To move data from the old single-file app, go to Settings → Backup and export from the old app, then import the file in the new one.

## Demo mode (temporary storage)

For demos and proofs of concept the app can run on temporary sample data that is kept apart from real data:

- **Settings → Demo mode → Switch to demo mode** (this browser only; real data is not touched). Data lives in the browser tab and is gone when the tab is closed.
- The demo bar lets you **Load sample data**, **Start empty**, **Save a copy** (a backup file you can restore in Settings → Backup) or go back to real data.
- Demo logins (password `demo1234`): Admin, Owner, Accountant, Sales, Driver, Helper. The sign-in screen has a button for each.
- A build with `VITE_DEMO=1` is a permanent demo (no real data, no way back). The GitHub Pages workflow builds this way.

## Hosting on GitHub Pages

The app is a static site (hash routes, no server needed), so it runs on GitHub Pages as is.

1. Commit and push `.github/workflows/pages.yml` and the rest of the work to `main`.
2. In the repository: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. The **Deploy to GitHub Pages** workflow runs on every push to `main` (or by hand from the **Actions** tab). It runs `npm ci`, the domain tests, `npm run build`, and publishes `apps/web/dist`.
4. The site is at `https://<owner>.github.io/<repository>/` (see the workflow's `github-pages` environment for the exact link).

The published site is a **demo** (it is built with `VITE_DEMO=1`): sample data, kept only in the visitor's tab, never real data. Pages for a private repository needs a paid GitHub plan.
