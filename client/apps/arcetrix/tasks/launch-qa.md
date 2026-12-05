# Arcetrix launch verification

Run the production build and start Arcetrix with `npm run start -- --port 3014`. In another terminal, run `ARCETRIX_TEST_URL=http://127.0.0.1:3014 node --test tests/site-smoke.mjs` from the Arcetrix app. Check amounts and state with `npm run test:checkout`. Run `npm run test:checkout-integration` after building to exercise the compiled checkout handlers against local provider and database fixtures.

| Journey | What to verify |
| --- | --- |
| New visitor | Open the homepage at mobile and desktop sizes. Navigate to each offering, Solutions, Pricing, About and Contact. Use the keyboard to reach navigation and the first action. |
| Core prospect | Browse capabilities, compare plans, then open the enquiry with the selected tier. Check that Core billing stays with the existing enrollment workflow. |
| DrinksHarbour shopper or vendor | Follow shopping to the marketplace. Follow vendor interest into Arcetrix contact. Check that both links describe their destination. |
| Managed website buyer | Compare a complete build price, deposit, later balance and management fees. Open checkout from each fixed package. Try an unknown package and open the receipt page directly without a reference. |
| Payment result | With test merchant configuration, complete a sandbox payment. Verify the receipt against the provider, reload it and confirm the same state. Repeat with an abandoned checkout. Check that a duplicate valid notification preserves one payment. |
| Support and policies | Reach all three policy pages through site navigation. Confirm the support and contact pages expose the public email and WhatsApp actions, with customer-controlled sending. |
| Search and errors | Confirm public pages have distinct titles, descriptions and canonical URLs. Visit an unknown path and find a way back to Arcetrix. Verify checkout and payment status are excluded from the sitemap and from indexing. |

The HTTP smoke test uses read-only requests. It covers server-rendered pages and internal links. Browser layout, keyboard interaction, and the configured Kora sandbox remain separate launch checks.

## Verification on 4 December 2026

- The final webpack production build completed. All 26 smoke checks passed against its Next.js request handler, including 18 page loads, internal destinations, Core and website pricing actions, canonicals, sitemap, checkout recovery, a real 404, and uncached malformed-reference rejection.
- The three package pages showed deposits of ₦225,000, ₦375,000, and ₦600,000, the remaining build balances, and monthly care charges. With checkout configuration absent, each page offered an enquiry and the verification endpoint returned 503 for a well-formed reference.
- Localhost binding was blocked by the workspace, so the smoke run used in-process request and response streams. Isolated Chrome exited before rendering. Browser layout, keyboard interactions, and a transaction with a configured Kora test merchant are still unverified.
