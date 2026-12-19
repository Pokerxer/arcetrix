# Fashion marketplace · 2026-12-19

[Arcetrix Fashion](../../client/apps/fashion/README.md) is a separate app at `client/apps/fashion`, registered as `arcetrix-fashion`. The [brief](../prompts/arcetrix-fashion-marketplace.md) and [beverage-only policy](beverage-marketplace-gate.md) both apply.

Core exposes `GET /api/fashion/catalogue` via the fashion router. Participants require an explicit server allowlist plus eligible industry, market, subscription, product, offer and variant records. Core determines prices and fulfilment stock. Its existing parcel quote, Korapay verification, order, account and shipment services back the storefront. The payment callback origin is configurable. There was no deployment, live payment, data migration or tenant activation.

The homepage at `/` is for shopping. In demo mode three shoppable campaigns feature six items. The live homepage shows up to three available Core offers with real boutique imagery. New in rotates among boutiques, picks the lowest available retail offer for each product after filtering by size and displays up to 12 unique products. The department and size filters persist for the browser session. Sample and Core preferences have separate keys. Quick view uses the selected variant and displays sold-out sizes, with no automatic addition to the bag. Both routes share the catalogue, profile preferences and bag. The studio runs only at `/fitting-room`. The app redirects old root outfit links there, keeping only public outfit slot IDs.

The demo has 20 pieces and 54 full-length styling previews across Female, Male and Kids. Each profile remembers the last outfit, model size and height on this device. Model settings never select purchase variants or change bag contents. Height scales the image from the floor and does not predict garment fit. Core recognises kids categories while preserving individual garment slots. Live photos require an approved model, size, offer and colour combination. Unsupported items use the flat-lay view. Saved looks and favourites are browser-local. Returns create drafts and require support follow-up.

The production build, ten app tests, a mocked two-store checkout test and 143 targeted server tests passed in the initial build. All four fashion projection tests passed after the profile changes. The full server run recorded 5,510 passed, 308 failed and 328 skipped. Most failures required sockets or disposable MongoDB fixtures. The route guard test independently flagged an Instagram webhook. See the [handoff](../superpowers/specs/RESUME-fashion-marketplace.md).

## Shop by department · 2026-12-19

The homepage shows stocked Women, Men and Kids departments. Each card counts distinct central products, ranks up to three category shortcuts by stocked product count and links to a filtered shop page. Portrait markers in the demo open the corresponding item. Core cards use an in-stock boutique photo with a Quick view button. The mobile buttons follow native scroll snapping and respect reduced motion. See the fashion README for ownership and checks.

The running Turbopack development server retained a failed department stylesheet lookup after the entry changed before its partial existed. The explicit relative import in app/styles.scss triggered a successful recompile. The Sass output is identical to the original completed source. Create future partials before referencing them.

## Product card previews · 2026-12-19

New In and catalogue grids use ProductCard. Pointer entry reveals a second image and previews the remaining photos once. Leaving restores the cover. The counter and arrow keys control photos manually. Reduced motion disables automatic progression and decorative zoom. The gallery starts with the chosen variant, deduplicates the offer media and adds in-stock views in the same colour. Previews never write purchase selection state. Sample outfit and editorial mappings live in samplePiece.ts only.
