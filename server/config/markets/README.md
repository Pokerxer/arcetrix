# server/config/markets — versioned market definitions

One file per market **version**: `<ID>.v<N>.js`. ID = ISO 3166-1 alpha-2, or
ISO 3166-2 subdivision where rules differ inside a country (`GB-ENG`, `IT-MI`,
`CH-ZH`, future `US-CA`). A published version is immutable — copy to
`v<N+1>` to change it; orders/invoices keep the version they were sold under.

`status`: `draft` (default for anything new) | `active` | `retired`.
A market trades only when `status: 'active'` AND its id is listed in
`INTERNATIONAL_MARKETS_ACTIVE`. Validation lives in
`server/services/markets/registry.js` and runs in tests.

Every legal/tax fact carries `verified: false` until a source in
`docs/saas/markets/pilots/` confirms it. Rules: `server/services/markets/README.md`.
