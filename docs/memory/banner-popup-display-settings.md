# Banner popup & display settings — what the storefront honors (2026-11-17)

## Placement controls and storefront rendering (2026-11-22)

- `/banner` redirects to `/banners`. Use the storefront placement filter and
  edit each campaign's slot, display order, and text position independently.
  Lower order values appear first; higher priority breaks ties. Slide-in and
  notification popups also have a viewport corner setting.
- Category and subcategory pages render Category Top campaigns. Shared
  storefront headers show configured announcements, while product pages use
  their existing header slot and payment routes keep the header clear.
  The Shop slot is used when no dedicated artwork takes precedence.
- The placement feed applies schedule, audience, device and type eligibility
  before limiting results. An omitted legacy device flag means eligible.
  Tenant web pages relay their storefront context and custom-site API keys
  continue to read only their own store's campaigns.
- Content position controls both axes independently of text alignment.
  Clickable artwork opens its configured destination without the text overlay
  blocking the link. Empty placements leave no promotion block.

Audit + fix session. Spec: `docs/superpowers/specs/2026-11-17-banner-popup-display-settings-design.md`.

## Now honored end-to-end

- **Device targeting** — popup fetch sends `device=desktop|tablet|mobile`
  (≤767 / ≤1023 / wider). Controller drops unknown values silently.
- **Audience tier** — signed-in viewers get `visibleTo: 'authenticated'`
  campaigns via `fetchWithAuth`; guests keep the all/guests feed. The editor
  flags saved new-customer, returning-customer and VIP audiences because the
  storefront feed does not evaluate these tiers.
- **Priority ordering** — `Banner.priorityWeight` (low 1 → urgent 4),
  `pre('validate')` hook keeps it in sync (`updateBanner` saves through the
  document). Placement/type reads and admin `sortBy=priority` sort by
  weight. Legacy docs: `node scripts/backfill-banner-priority-weight.js`
  (`--dry` to report). Note: the weight ALSO derives at construction via a
  schema default function — Mongoose 9's `validateSync()` runs no
  middleware, so freshly built documents carry the rank without a save.
- **Default popup delay** — 15s server-side, matching admin/storefront.

## Route order is load-bearing

`GET /api/banners/placement/:placement` runs `resolvePublicTenant` THEN
`optionalProtect`. Tenant middleware skips subdomain resolution when
`req.user` exists — identity first would break signed-in visitors on tenant
storefronts.

## Removed

Dead `Banner.getActiveBanners` static (its `query.$or` was assigned three
times, silently dropping tenant/visibility filters; zero callers).

## Verified working before this session (untouched)

Triggers, variants, positions, frequency caps, 30-min pacing, rotation,
close/backdrop/Escape, email capture, coupon reveal.
