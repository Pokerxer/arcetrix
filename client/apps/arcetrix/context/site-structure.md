---
name: site-structure
description: Arcetrix routes, source files, customer handoffs and Core screenshot provenance.
type: context
---

# Arcetrix site structure

The Arcetrix Next.js app serves public marketing pages and website-deposit endpoints. `next.config.ts` keeps trailing slashes. Use the app's Node runtime for checkout and payment reconciliation.

| Route | Purpose |
| --- | --- |
| `/` | Lead with Arcetrix Core and generate demo/WhatsApp leads ([homepage-leads.md](../tasks/homepage-leads.md)); websites and DrinksHarbour follow as add-ons. The 3D diagram uses [hero-design.md](hero-design.md). |
| `/core/` | Explain the software, feature families, plans and assisted onboarding. |

Homepage `#modules` (`src/components/landing/ModuleGrid.tsx`) tiles every `CORE_MODULES` entry by group. Feature pages end with "Connected across Core" from `CORE_CONNECTIONS`; `/pricing/#core` lists `CORE_PLAN_INCLUDES`. The hero "Core from" price is `CORE_FROM_PRICE_USD` (international book); the module grid shows both books. Background: [odoo-insights.md](../tasks/odoo-insights.md).
| `/core/apps/` | All apps: every `CORE_MODULES` entry as a card under its `CORE_GROUPS` heading, linking to the module anchor on its feature page, then plans/demo CTA. Source `src/app/core/apps/`. |
| `/core/features/{sell,stock,money,people}/` | Dedicated feature pages, with stable module anchors and 19 masked Core screenshots. |
| `/drinksharbour/` | Explain the marketplace and route shoppers, vendor applicants and order support to DrinksHarbour. |
| `/websites/` | Explain the website formats, delivery process, monthly care and optional Core integration. |
| `/solutions/` | Workflows for retailers, wholesalers, showrooms and beverage businesses. |
| `/pricing/#core` | Core subscription rates, trial and location add-ons. |
| `/pricing/#websites` | Website build, deposit, balance and care amounts, plus the custom quote path. |
| `/about/` and `/contact/` | Company facts and product-aware enquiry drafts for email or WhatsApp. |
| `/support/` | Separate support paths for Core, managed websites and marketplace orders. |
| `/terms/`, `/privacy/`, `/payments-policy/` | Arcetrix site, data and payment policies. |
| `/checkout/?plan={brand-site,showroom,online-store}` | Review the fixed quote package and open the Kora-hosted kickoff payment. |
| `/checkout/return/?reference=…` | Verify the deposit with the server and show the current payment status. |

## Maintain the source

- Shared navigation, footer and contact destinations are in `src/components/site-chrome.tsx` and `SectionNav.tsx`. The root layout owns the skip link. Each page provides `main#main`.
- The company offering summaries live in `src/content/offerings.ts`. The role-specific workflows live in `src/content/business-solutions.ts`. Page compositions and longer copy live in the corresponding `src/app` routes.
- `src/content/core.ts` holds Core feature descriptions and public plan figures. Update it when `server/config/erm-plans.js` changes. Marketplace commission terms belong with DrinksHarbour: they live in `src/content/drinksharbour.ts` (copied from the `commissionRate` values in the same server file) and render on `/drinksharbour/#commission`. The screenshot and module directory components live in `src/components/core`.
- **Two price books** (owner request 2026-12-18, [global-positioning-and-pricing.md](../tasks/global-positioning-and-pricing.md); supersedes the 2026-12-08 live-FX display). **International**: fixed USD list prices in `src/content/international-pricing.ts`, the default for crawlers and overseas visitors, invoiced by Arcetrix (no online international checkout). **Nigeria**: naira in `core.ts` / `website-pricing.ts`, charged by Core billing and Kora. Both books are in the static HTML via `<RegionPrice>` (`src/components/region/`); `<html data-region>` picks one (`.region-intl` / `.region-ng` in `globals.css`). A boot script in `layout.tsx` chooses `?region=` → saved choice → IP country (`arcetrix-country` cookie, set by `src/proxy.ts` from Vercel's `x-vercel-ip-country`; `NAIRA_COUNTRIES` in `region.ts`) → `Africa/Lagos` time zone (local dev / no header) → international; `<RegionSwitch>` lets visitors change it. Website deposit checkout is Nigeria-only, so international cards link to a contact quote. Adding a plan means adding its USD price too — `tests/international-pricing.test.mjs` fails otherwise.
- `src/content/website-pricing.ts` is the single source for website package prices, scope and checkout eligibility. Scope is agreed before the deposit. The online checkout collects 50% of the build only. The balance falls due after site approval and before launch. Monthly care begins at launch. Read [full-website-launch.md](../tasks/full-website-launch.md) before changing a rate.
- `src/app/api/checkout` contains initialize, verify and signed Kora webhook handlers. `src/lib/checkout` holds merchant, persistence, status and amount-verification logic. Arcetrix's payment store is separate from existing Core and DrinksHarbour payments.
- Core prospects use `/contact/?interest=core&plan=…` or the Core demo dialog. Existing customers use Core Settings → Billing. Website and marketplace enquiries preselect their topic via `interest=websites` and `interest=drinksharbour`. Email and WhatsApp actions open drafts for visitors to send.
- The public destinations are listed in `src/app/sitemap.ts`. Keep checkout and payment returns excluded from indexing. Maintain route and smoke coverage in `tests/`.

## Core screenshots

`public/core/screenshots/` contains 19 captures sized at 1440×810. They came from the local Core admin against a local copy of production data. Before capture, names, contact details, addresses, prices and tenant branding were masked in the DOM. Use the same masking process for new captures and review each image before publication.

| Group | Assets |
| --- | --- |
| Sell | `pos`, `sales`, `pricing`, `contacts`, `ecommerce` |
| Stock | `inventory`, `valuation`, `warehouses`, `transfers`, `purchases`, `vendors`, `logistics` |
| Money | `invoice`, `accounting`, `reports`, `analytics` |
| People | `employees`, `attendance`, `appraisals` |

Store analytics uses a demo dashboard with blurred figures. Vendor bills and appraisals show empty states. The original capture excluded the catalogue and shift roster. Keep customer counts, uptime figures and testimonials out of public copy until verified.
