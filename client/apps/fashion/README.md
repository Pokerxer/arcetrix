# Arcetrix Fashion

The independent fashion storefront lives beside `platform` (DrinksHarbour), `arcetrix` and `admin` (Arcetrix Core). It shares the existing Express backend. See the [original brief](../../../docs/prompts/arcetrix-fashion-marketplace.md) and [delivery notes](../../../docs/memory/fashion-marketplace.md).

## Run locally

Use Node 22 and the client workspace dependencies. From this directory run `npm run dev` and open [localhost on port 3004](http://localhost:3004). Without a Core URL the development server uses the sample collection. To preview an optimised build with the same sample collection, run `FASHION_DEMO=true npm run build` then `FASHION_DEMO=true npm start`. A production build without an API URL or explicit demo mode displays an offline state.

The local collection includes 20 pieces across three fictional boutiques. Open Fitting Room from the menu, select an alternate top, choose M, use Try on, open Shop the look and select S for the trousers. Review delivery using the prefilled fictitious address. Test a decline then retry. The order appears on this device and no funds or stock move.

## Connect to a Core test environment

1. Copy [.env.example](.env.example) to the app's local environment file. Set `FASHION_DEMO=false`, set `CORE_API_URL` to the trusted API base ending in `/api`, and set the exact public `FASHION_ORIGIN` without a trailing slash on the server and app. Keep gateway credentials on Core.
2. In the Express environment, allow only participating boutique slugs in the comma-separated `FASHION_BOUTIQUES` setting. Empty means no participating stores. An approved, active or trialling fashion business must have approved canonical fashion products and active published online offers with NGN retail variants and sellable inventory. Existing Core publication and marketplace location controls remain authoritative. This release uses operator configuration for participation.
3. Visit `GET /api/fashion/catalogue` to check the public projection. The server uses Core's pricing and warehouse availability services. Tenant overrides, central images and variant photos are public only for eligible offers. No additional database or catalogue seed is required.
4. Optionally put a JSON array of approved photographs in the server-only app variable `FASHION_LOOKS`. Each object has an HTTPS image and either one dress or a top and bottom from the feed. The offer field is the SubProduct ID. Colours must match exactly. Use a single line for environment settings.

```json
[{"image":"https://assets.example/look.webp","model":"Female","size":"M","pieces":[{"offer":"TOP_OFFER_ID","colour":"Ivory"},{"offer":"TROUSER_OFFER_ID","colour":"Black"}]}]
```

5. Configure `NEXT_PUBLIC_FASHION_SUPPORT` before building for support drafts. Configure a private `FASHION_CHECKOUT_SECRET` of at least 32 random characters on the app and set `FASHION_PAYMENTS=enabled` only against a tested sandbox. Test guest and customer checkout, including callback to `/payment/verify`, signature validation, repeated verification, merchant order allocation, stock deductions and shipment events before live activation. The app uses the Core parcel quote, Korapay and order endpoints. A closed unpaid attempt allows a fresh checkout. A pending attempt keeps its original key and selection in the same tab.

## Files and checks

- `app` handles server-rendered routes, metadata and the checkout API. `components` owns the studio, catalogue, drawer, bag, account and checkout UI.
- `lib` defines public types, variant and outfit rules, shared requests and preview fixtures. `public/studio` contains original generated demo assets.
- Run `npm test`, `npm run typecheck`, `npm run build`, then `node --test tests/checkout.cjs`. The last test calls the built route with mocked network responses. Run `node --test __tests__/fashionMarketplace.test.js` from the server for catalogue access and projection tests.
- Check a desktop pointer, keyboard and 390, 768 and 1440 px browser layouts in a host that allows local listeners. Confirm the correct size and colour survive checkout, an unlisted boutique disappears and neither marketplace can list the other’s products.

## Fitting room profiles

Use the Female, Male or Kids selector to change wardrobes. Each profile remembers a model size and height locally. The size picks a studio photograph. Height scales the view uniformly from the floor. These are styling references only. Always choose an actual in-stock variant separately when shopping.

- `lib/models.ts` owns profile defaults, limits and wardrobe rules. `lib/studio.ts` pairs looks with approved images. `components/useShop.ts` keeps model choices separate from purchase variants.
- `components/ModelPicker.tsx` and `app/_model-picker.scss` provide the controls. `components/Studio.tsx` uses the selected profile for the image, product rails and mobile tray.
- In each live photo entry set `"model":"Female"`, `"Male"` or `"Kids"` and a matching `"size"` string. Adult sizes are S, M, L and XL. Kids sizes are 4Y, 7Y and 10Y. Legacy entries infer the department and default size. Use a full-length image on white with the shoes at the bottom. Missing combinations fall back to product photos.
- Check profile switching, height limits, outfit cycling, reload, saved looks, and independent shopping sizes before release.

## Storefront and fitting room

The homepage at `/` is the storefront. `components/Home.tsx` and `app/_home.scss` own the opening campaign, department shopping and new arrivals. Use only published offers for the live storefront. Demo campaign photography belongs under `public/studio`. The fitting room at `/fitting-room` keeps its own model, outfit and shopping controls.

1. Keep the wordmark and Home links pointed at the storefront. Route catalogue, navigation, saved outfits and Try on to the fitting room. Forward old root outfit links to the new address using only outfit slot IDs.
2. Test direct entry, quick view, saved outfits, mobile menu and browser back navigation. Verify height and size survive the round trip.
3. Rebuild the standalone demonstration and check its embedded assets, separate pages, department filtering and checkout flow.

## Homepage graphics and selection

Keep the homepage shoppable throughout ordinary vertical scrolling. The campaign supports previous and next buttons, touch and keyboard navigation. Its product markers share the image coordinate system. The sample campaigns are separate from live Core offers. Live queries continue to use real boutique images, variants and prices.

- `components/Campaign.tsx` and `app/_campaign.scss` hold the featured edits. `components/Home.tsx` composes the storefront. `lib/homeMotion.ts` and `components/useHomeMotion.ts` drive image movement and reading progress. Disable decorative movement for reduced motion.
- `components/Arrivals.tsx` and `app/_arrivals.scss` handle product discovery. Check department and size availability, navigation, quick view, saving, checkout and returning to the same part of the page.
- Keep scrolling native. Test actual taps on campaign pieces after changing slides, scroll back to the top, check narrow screens and reduced motion, and confirm that all assets resolve in the packaged preview.

## Shop by department

- Build Women, Men and Kids from sellable offers in `lib/departments.ts`. Count each catalogue product once and link to populated categories within that department.
- Keep portrait markers attached to the photographed sample pieces. Use the actual in-stock item image and quick view in live mode. Never substitute a sample portrait for live stock.
- `components/Departments.tsx` and `app/_departments.scss` own the cards, quick views and mobile navigation. Check swipes, direct selection, keyboard focus, reduced motion and category links alongside the existing homepage checks.

When adding a Sass module, create the file before editing the entry stylesheet. An active Turbopack session may retain a failed lookup. Check that the development CSS contains `.deptStrip` after the update.

## Product card photos

Share the same ordered photos across New In, catalogue cards and the product page. Show the chosen variant first, skip duplicates, and keep shopping selections independent of previews. Check pointer entry and exit, the photo button on touch screens, arrow keys, reduced motion and failed loads. Keep the horizontal shelf available for scrolling on mobile.

## Shop and boutique pages

Use `lib/shopResults.ts` for sellable variant matching, product grouping, comparisons and shareable filter links. Keep the shop controls and filter dialog in separate components. Test the same URLs across /shop, departments and individual boutiques. Verify size and price consistency, search, sorting, reset, empty results, focus return and the existing card photo controls.
