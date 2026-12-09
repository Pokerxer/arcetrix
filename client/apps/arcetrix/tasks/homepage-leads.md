---
name: homepage-leads
description: Homepage rewritten to lead with Arcetrix Core and generate demo/WhatsApp leads (marketing + sales + SEO review, 2026-12-08); owner decisions recorded, follow-ups listed.
type: task
status: done (uncommitted); owner questions answered 2026-12-08
created: 2026-12-08
---

# Homepage → lead generation (2026-12-08)

Replaces the three-equal-offerings layout from [homepage-positioning.md](homepage-positioning.md).
Owner decisions (2026-12-08): **lead with Core**. Use the headline **"Know your stock, sales and cash. In every shop."**

Inputs: marketing, sales and SEO reviews by the agency agents. Their full notes are kept outside the repo, in the session notes folder (`homepage-{marketing,sales,seo}.md`). Everything below restates `src/content/*.ts`. No figures, testimonials or promises were added.

## What changed

- `src/app/page.tsx`. Sections in order:
  1. Hero: new h1, "POS, inventory and accounting software … in Nigeria" intro, primary **Book a Core demo** (opens the dialog), secondary **Chat on WhatsApp**, then a line reading "Plans from ₦/month, paid in naira · trial for eligible new workspaces", linking to plans. Price and trial values are computed from `core.ts`.
  2. `#problems` "Sound familiar?": six owner pains, each mapped to a module.
  3. Modules, then proof screens (copy updated).
  4. How it works: retitled. "Beverage retailer" was removed from the lead sentence so Core doesn't read as beverage-only.
  5. `#solutions`, with a fallback to WhatsApp.
  6. `#offerings`, moved down as add-ons.
  7. `#before-you-book`: six objections answered from `CORE_FAQS` / `CORE_PLAN_INCLUDES`.
  8. Closing: demo, WhatsApp and pricing links.
- Metadata:
  - title `POS, Inventory & Business Software in Nigeria | Arcetrix`
  - description built from the price and trial constants
  - page-level openGraph with `og:url` and `en_NG`
- JSON-LD on the homepage: Organization, WebSite and SoftwareApplication. The AggregateOffer is built from `CORE_PLANS`. No ratings and no ₦0 trial offer.
- `ContactDialog` is now mounted on the homepage. It has four new optional selects: how they track stock today, product count, staff logins and start timing. Product and staff bands match the plan caps. A `data-source` attribute on each demo link adds a "Sent from" row, such as `home-hero`, to the email or WhatsApp draft.
- `ModuleGrid.tsx`: new h2. Demo link first, then plans, then "See all N apps".
- `ProofScreens.tsx`: new h2. The hard-coded "Nineteen" is now `CORE_MODULES.length`. A demo button was added.
- `home.module.css`: `.painGrid`, and the heroNote link style.

**Gotcha:** a link that opens the dialog (`data-contact`) must be a plain `<a>`, not next/link `<Link>`. `Link` calls `preventDefault` for client-side navigation, and the dialog listener ignores events that are already prevented, so the visitor would land on `/contact/` instead.

## Verified

`npm run typecheck`, `npm run build` and `npm run test:checkout` (7 tests) all pass.

In the browser with `npm start -- -p 3010`:
- title, meta description and og:url are correct;
- the JSON-LD lists the 5 priced plans;
- the hero demo opens the dialog;
- the WhatsApp draft includes the new rows and "Sent from: home-hero";
- 1024px and 375px: no sideways scroll.

All of this is uncommitted.

## Decisions (2026-12-08)

The owner answered the open questions. All changes below are uncommitted.

- **Websites require Core.** Every Arcetrix website runs on a Core subscription.
  `offerings.ts` fact row is now "Included — Connected to your Arcetrix Core workspace…",
  the steps heading/intro no longer say the connection is optional, the highlight reads
  "Live connection to your Core workspace", and the `/websites/` FAQ "Does my website
  need Arcetrix Core?" now answers "Yes" (it used to hint custom setups could skip Core).
- **Unverified feature-page claims rewritten as plain facts** in `core.ts`: no "grow
  faster", "in real time", "in seconds", "Get paid faster" or "Never miss a reorder
  window". Taglines are now "Ring up sales at the counter" and "Invoice customers and
  track payments". `grep -rnE "in seconds|faster|real time|real-time|Never miss" src/`
  returns nothing — keep it that way.
- **Channels:** `contact@arcetrix.com` and WhatsApp are both monitored. No change.
- **One demo label: "Book a Core demo"** (CoreHero, CoreFaq, CoreFeaturePage,
  `/core/apps`, the `core.ts` FAQ answer). The site-wide header button is now
  **"Book a demo"**: a plain `<a href="/contact/?interest=core" data-contact="demo">`
  in `site-chrome.tsx`. It opens the dialog on pages that mount `ContactDialog`
  (`/`, `/core/`) and falls back to the contact page elsewhere. The contact page stays
  reachable from the footer "Contact" link. Feature pages and `/core/apps` don't mount
  the dialog, so their demo links stay `<Link>` to the contact page.

Verified 2026-12-08: typecheck, build, `test:checkout` (7 pass); browser at 1024px and
375px on `/`, `/core/`, `/websites/` — no sideways scroll, header button fits the
two-row mobile header, and opens the dialog on `/` and `/core/`.

- **DrinksHarbour vendor terms: choose commission or markup on cost.**
  `/drinksharbour/` has a "Choose how you're paid" block (`#commission`) with two
  option cards. Commission shows the rate table by Core plan. Markup on cost explains
  cost plus an agreed markup, with no percentage, and links to "Ask about markup terms".
  The FAQ "How do vendors get paid?" explains both. Rates
  come from `src/content/drinksharbour.ts`, which mirrors `server/config/erm-plans.js`.
  No markup percentages are published. Verified: typecheck, build, `test:checkout` (7
  pass), and the browser at 1024px and 375px with no sideways scroll.

- **Prices in US dollars at the current rate.** Every displayed price converts from
  naira via `src/lib/fx.ts` and `src/lib/price.ts`. See `context/site-structure.md`.
  Payment is still charged in naira, and the pricing pages, checkout and payments policy
  say so. Verified 2026-12-08: build (`/`, `/core`, `/core/apps` and `/pricing` revalidate
  every 1h), `test:checkout` 7 pass, no ₦ list prices left on those pages, the checkout
  shows "$329 (₦450,000)", and no sideways scroll at 375px.

## Follow-ups

- **Not done:**
  - no conversion tracking on demo or WhatsApp clicks;
  - `/contact/` ContactForm doesn't ask the new qualifiers;
  - weak feature-page titles ("Sell | Arcetrix Core");
  - `images.unoptimized` serves full-size PNGs to phones.
- **Unverified:** keyword volumes. The SEO review had no Search Console or Keyword Planner data.
