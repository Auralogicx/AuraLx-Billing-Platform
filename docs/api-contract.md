# Backend API contract (planned .NET / C# services)

The React app (`apps/web`) reads and writes data only through a storage adapter (`apps/web/src/data/adapters.js`). Today it uses `localAdapter` (browser `localStorage`, key prefix `bb_`). When `VITE_API_BASE_URL` is set at build time, it uses `restAdapter`, which expects the contract below. A .NET backend can therefore replace browser storage without any UI change.

## Phase 1: Store service (drop-in for browser storage)

One small .NET minimal-API service. It stores the same documents the app keeps today: one JSON document per key.

| Method | Path | Body | Response |
|---|---|---|---|
| `GET` | `/api/v1/store` | none | `200` `[{ "key": "cfg", "value": "<json string>" }, …]` |
| `PUT` | `/api/v1/store/{key}` | `{ "value": "<json string>" }` | `204` |

- Keys: `cfg cust prod pay inw sup spay trip emp eadv day out` and `bills-YYYY-MM`, one per month. These are the same as the v8 storage keys and backup format.
- `value` is the JSON text of the collection, stored as is.
- Auth: `Authorization: Bearer <token>` (the adapter already sends it when given one). Status codes: `401`/`403` for auth failures, `413` when a document is too large, `5xx` for retryable failures.
- With a live backend the app polls `GET /api/v1/store` every 45 s and on window focus, except while a bill is being edited or an input has focus.
- Migration: export a backup in the app (Settings → Backup) and `PUT` each `data` key. Or import the backup into the app once it points at the server.

## Phase 2: resource microservices (target)

Split by business area. Each service owns its data and exposes plain REST resources:

| Service | Resources |
|---|---|
| Billing | `GET/POST /api/v1/bills`, `GET/PUT/DELETE /api/v1/bills/{id}`, `POST /api/v1/bills/{id}/payments` |
| Customers | `/api/v1/customers`, `/api/v1/customers/{id}/ledger`, `/api/v1/customers/{id}/payments` |
| Inventory | `/api/v1/products`, `/api/v1/inward`, `/api/v1/suppliers`, `/api/v1/suppliers/{id}/payments`, `/api/v1/stock` |
| Dispatch | `/api/v1/outward`, `PUT /api/v1/outward/{id}/returns`, `POST /api/v1/outward/{id}/approval`, `DELETE /api/v1/outward/{id}/approval`, `/api/v1/trips` |
| People | `/api/v1/employees`, `/api/v1/employees/{id}/advances`, `/api/v1/payroll/{yyyy-mm}`, `POST /api/v1/auth/login` |
| Settings | `GET/PUT /api/v1/settings` |

Rules for every service: plural nouns, standard verbs (`GET` read, `POST` create, `PUT` replace, `PATCH` partial update, `DELETE` remove), `201` with a `Location` header on create, RFC 7807 problem details for errors, `?from=&to=&page=&pageSize=` for lists, and amounts as decimals rounded to 2 places.

Server-side rules must match `apps/web/src/domain/*` exactly. That covers carried-forward balances (`shiftLater`), the payment cap, the Sales Person edit window, reconciliation tolerances and the last-Super-Admin guard. The domain tests and `tests/baseline.json` define the expected numbers, so port them as the service's test suite. Also: PINs must be hashed on the server. v8 stored them in plain text.

## Trips, advances and wastage (v9.11)
- A trip (`/api/v1/trips`) is `{ vtype, vno, driver, sales, helpers: string[], dep, arr, cash, fuel, toll, load, bata, food, misc, comments, advs: [{ emp, amt, at, note }], dir: "in"|"out", link }`. `link` is the inward entry or outward entry id. Balance = `cash − (fuel + toll + load + bata + food + misc)`.
- `POST /api/v1/outward` takes the trip in the same body (`trip`) and returns the entry with its linked trip. Deleting an entry deletes its trip.
- `GET /api/v1/inward` and `GET /api/v1/outward` accept `from`, `to` (YYYY-MM-DD) and `route` query parameters.
- Salary: `POST /api/v1/employees/{id}/salary/{YYYY-MM}` with optional `{ recover }` records the advance recovery (at most the advance balance and the monthly salary); `DELETE` on the same URL undoes it. The unrecovered advance balance carries to the next month.
- Bill rows have an optional `wst` (wastage kg). The outward reconciliation uses damage + wastage of the linked bills.

## Formulas (v9.16)
- `GET /api/v1/settings/formulas` returns `{ id: expression }` for the formulas that differ from the defaults; `PUT /api/v1/settings/formulas/{id}` with `{ expression }` saves one (400 with a reason when invalid); `DELETE` restores the default. Ids and variables are listed in the client's `FORMULAS` registry (`stock.available`, `inward.total`, `inward.balance`, `supplier.payable`, `trip.expense`, `trip.balance`, `outward.damage`, `outward.expectedCrates`, `outward.expectedWeight`, `outward.expectedCash`, `payroll.recover`, `payroll.net`, `customer.balance`). Expressions: numbers, the formula's variables, + - * / ( ), min, max, abs. The service must evaluate with the same safe parser (no eval).

## Form configuration (v9.17)
- `GET /api/v1/settings/forms` returns `{ formId: { sections: [{ id, title }], layout: { sectionId: [fieldId] }, fields: { id: { label, hint, placeholder, required, hidden } }, custom: { id: { label, type, options, def, formula, unit, showInList } } } }` for the forms that were changed (form ids: `inward`, `outward`, `employee`, `trip`). `PUT /api/v1/settings/forms/{formId}` replaces one; `DELETE` resets it to the built-in layout. Custom field types: text, number, date, datetime, select, checkbox, textarea, formula.
- Records (inward entries, outward entries, employees, trips) carry an optional `x` object with the custom field values by field id. The services must store and return `x` unchanged. Calculated values are computed by the client when the record is saved.
