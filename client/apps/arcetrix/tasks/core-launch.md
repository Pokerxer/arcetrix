# Arcetrix Core launch pages

## Deliverables

- `src/components/CorePage.tsx` introduces Core with a workspace screenshot, points visitors to relevant feature families and explains the path from demo to workspace billing.
- `src/app/core/features/[group]/page.tsx` and `src/components/core/FeatureSections.tsx` give each of the four feature families its own route and preserve the 19 individually linked module screenshots and descriptions.
- `src/components/core/core-marketing.module.css` scopes the layouts to Core and inherits the red Arcetrix identity from the shared theme.
- `src/content/core.ts` remains the source for feature descriptions and public plan information. `server/config/erm-plans.js` remains authoritative for the trial, limits and charges.

## Decisions

- Core serves retailers, wholesalers and showrooms. A Core demo uses the Arcetrix contact path. Existing workspace owners prepay and renew in Settings → Billing, where plan limits and add-ons are enforced.
- The Core overview links to the site-wide plan comparison. Quotes for Custom and prospective client conversations use the site contact flow.
- Verified feature information and the masked screenshots are retained. The four feature families replace the single long stack of nineteen screenshots, so visitors can jump to the work they do and load screenshots only when needed.

## Acceptance

- Core, Sell, Stock & supply, Money & reporting and People open through ordinary navigation with stable module fragments.
- The Core pricing section opens the centralized plan comparison and directs current customers to workspace billing without duplicating payment collection.
- Every screenshot is present, all pages compile and the content remains readable at a mobile width.
