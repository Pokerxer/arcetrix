# Admin sourcing workspace "nothing is selectable" — stale dev server chunks

2026-11-30: Request 6b0d84c42a1c16047f36d492 (SAFA Coffee & More, `under_review`)
sourcing tab appeared broken in the browser: product search combobox returned
nothing, tenant/vendor Listbox would not select, quantity field not editable.
Business-operations sources and their vitest suites were fine (all 5 pass), so
the components were correct.

Root cause: the admin dev server on :3000 was a long-running process from
16:38 that served a stale `.next-dev` build — every static asset 404ed
(`_next/static/css/app/layout.css`, `main-app.js`, all app chunks and fonts).
The page therefore rendered bare SSR HTML with zero JavaScript and zero CSS:
Headless UI Combobox/Listbox are effect-driven, so nothing responded, and
controlled number inputs never updated. Same failure family as
`admin-missing-vendor-chunk.md` (dev/production output collision), not a code
regression.

Fix: killed both stale admin dev processes, restarted `npm run dev` on :3000
(fresh `.next-dev` rebuild). Verified end-to-end with Playwright (headless
Chromium, super_admin session): product search on the Caramel Syrup line
("jameson") listed catalogue options, selecting "Jameson Black Barrel Reserve
Series Irish Whiskey" populated the line, the vendor dropdown listed Wyn City
warehouse entries (₦38,675.65/unit, 1 of 1 available), selecting it populated
unit quantity, pack size 6, platform cost, unit price ₦42,300 and line total
₦42,300 with status Available. No code changes were needed.

Same-day follow-up ("vendor not selecting"): the Monin Syrup line's intake
data carried unit `"16000"` (OCR/typing noise — a price, not a unit), which is
outside the pack and single-unit vocabularies. `requestedContainerUnit` in
`server/services/businessSourcingRecommendation.js` returned it verbatim, so
`requestedUnits` scored 0 for every listing, `marketplaceLineOptions` produced
no selectable option and the vendor picker rendered all entries disabled —
"product available in vendor but not selecting". Fix: unrecognized units now
fall back to `'unit'` (single) so the line still matches single-unit offers;
quantity still bounds allocation and `verifySources` validates through the same
matcher, so saves stay consistent. Regression test added to
`__tests__/businessSourcingPricing.test.js` (21 pass there; the full server
suite's 96 failures are pre-existing mongo/environment tests, none referencing
the sourcing recommendation module). Verified in the browser: the Monin line's
vendor entries are enabled, Wyn City selects, fields populate (unit quantity 1,
pack size 12, platform cost ₦24,355.09, unit price ₦26,700, line total
₦26,700, status Available).

Notes for next time:
- Symptom signature: page fully unstyled in browser + all `_next/static/*`
  requests 404 = stale/corrupt dev dist dir, not broken components.
- Check `lsof -iTCP:3000 -sTCP:LISTEN` for duplicate `next-server` processes
  before debugging UI code; the admin dev dist dir is `.next-dev`
  (`next.config.mjs` routes development there, `.next` stays production).
- Vetting the UI needs marketplace data: this request's six lines are syrups
  with no linked product and no marketplace listings, so their vendor dropdowns
  legitimately show only "Manual sourcing". A viable tenant option requires a
  catalogue product with published subproduct sizes and warehouse stock.
