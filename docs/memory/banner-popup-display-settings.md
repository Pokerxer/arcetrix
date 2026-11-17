# Banner popup & display settings — what the storefront honors (2026-11-17)

Audit + fix session. Spec: `docs/superpowers/specs/2026-11-17-banner-popup-display-settings-design.md`.

## Now honored end-to-end

- **Device targeting** — popup fetch sends `device=desktop|tablet|mobile`
  (≤767 / ≤1023 / wider). Controller drops unknown values silently.
- **Audience tier** — signed-in viewers get `visibleTo: 'authenticated'`
  campaigns via `fetchWithAuth`; guests keep the historical all/guests feed.
  `returning_customers`/`vip` stay unreachable (needs order/loyalty data on
  a public route) — deliberate, not faked.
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
