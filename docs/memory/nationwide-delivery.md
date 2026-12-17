---
name: Nationwide marketplace delivery
description: Published delivery promise, canonical pages, and checkout display boundary
type: project
---

The DrinksHarbour marketplace serves all 36 Nigerian states and the FCT. Same-day service applies to eligible FCT addresses on orders placed before noon, subject to stock. Since 2026-12-05, public pages direct shoppers to checkout for an estimated arrival date instead of publishing a single interstate delivery window.

Use `client/apps/platform/src/lib/deliveryCopy.ts` for public timing. The canonical nationwide policy is `/shipping-info`; `/delivery/abuja` and `/delivery/lagos` are city guides. Keep the visible FAQ answers, FAQ JSON-LD and public `llms.txt` aligned. The delivery pages and FAQ are in `/sitemap.xml`, advertised by `/robots.txt`. Update sitemap modification dates after significant content changes.

Marketplace checkout outside the FCT shows the estimated arrival date and doorstep charge from the parcel quote. The product page and cart show estimates before checkout. FCT checkout uses local zone or road-distance rates. `GET /api/shipping/calculate?checkout=true` returns `deliveryDaysMin: 0` and `deliveryDaysMax: 0` for Abuja orders quoted before noon Lagos time, including free delivery. The checkout summary displays this as same-day delivery with the Lagos calendar date. The saved order uses the day range from its delivery quote. See `docs/memory/interstate-delivery-pricing.md` for the parcel flow and collection-point boundary.

Brand positioning leads with DrinksHarbour as a Nigerian online beverage marketplace. Nationwide delivery is available today. The seller network is growing across Nigeria, so invitations to apply should describe the expansion without claiming existing seller coverage in every state. Keep Abuja in the origin story, verified business address and local same-day service.
