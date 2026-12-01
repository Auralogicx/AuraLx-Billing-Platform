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
