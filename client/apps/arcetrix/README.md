# Arcetrix website

The parent-company website presents Arcetrix Core, DrinksHarbour, and the Website Design & Management service. It includes segment pages, pricing, contact and support, policies, and hosted website-deposit checkout.

## Run locally

Requires Node.js 22–24 and npm.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. Run `npm run typecheck`, `npm run test:checkout`, and `npm run build` to verify the app. After building, run `npm run test:checkout-integration` to exercise the compiled checkout handlers with test doubles. See [the launch QA notes](tasks/launch-qa.md) for the site smoke check. Run `npm start` after the production build to serve it. The project uses the Next.js Node runtime for payment routes. Most public pages are prerendered at build time.

The site works without payment configuration and provides a contact option for website deposits. The contact page prepares email or WhatsApp drafts for visitors to review and send.

## Website deposits

Copy [`.env.example`](.env.example) to `.env.local` or configure the same variables in the deployment environment. Keep merchant and database credentials server-side.

| Variable | Purpose |
|---|---|
| `ARCETRIX_SITE_URL` | Website origin used for SEO, Kora callbacks, and validating same-origin checkout requests. Set before build and start. |
| `ARCETRIX_CHECKOUT_ENABLED` | Set to `true` to offer new hosted deposits. With payment credentials still present, existing payment lookup and webhook verification stay available when new checkout is paused. |
| `ARCETRIX_KORA_SECRET_KEY` | Arcetrix's Kora merchant secret. Use a test key in staging. |
| `ARCETRIX_MONGODB_URI` | Connection string for an application user restricted to the Arcetrix payment database. |
| `ARCETRIX_MONGODB_DB` | Target database name. Defaults to `arcetrix`. |

Kora Checkout Redirect uses `/checkout/return/` for visitors and `/api/checkout/webhook/` for webhooks. Use the exact HTTPS charge notification URL configured with the trailing slash. Check a sandbox success, decline, abandoned checkout, retry, and webhook delivery before enabling live payments. Checkout uses the [shared website catalog](src/content/website-pricing.ts) to validate prices. The buyer confirms the written scope and can check the deposit using the Arcetrix reference. A verified deposit credits part of the build fee. The build balance and monthly care are invoiced separately.

Operations can match the Arcetrix reference across the Kora merchant dashboard and the private `website_payments` collection. The record holds the customer contact, project package, agreed prices, payment status, and verified payment time. Apply the deposit to the written project scope and contact the customer for kickoff. Investigate unresolved attempts or amount discrepancies using the same reference before requesting another payment. Review cancellations and refunds through the payments policy and Kora merchant operations.

Arcetrix Core continues to use its own workspace billing. DrinksHarbour retains its storefront checkout and order support.

[Kora checkout documentation](https://developers.korapay.com/docs/checkout-redirect) · [Kora webhook documentation](https://developers.korapay.com/docs/webhooks)

## Project map

- [Launch decisions and pricing](tasks/full-website-launch.md)
- [Routes and shared components](context/site-structure.md)
- [Brand theme](context/theme.md)
- [Core and company context](CLAUDE.md)
- [3D artwork and credits](public/models/CREDITS.md)
