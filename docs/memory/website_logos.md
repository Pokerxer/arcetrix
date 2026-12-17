# Website logo assets

Updated 2026-09-08 using the two user-supplied PNGs.
- `logo-wordmark.png`: horizontal logo for platform/admin navigation.
- `logo-full.png`: wine-glass emblem for footer, age gate and admin authentication.
- Platform assets live in `public/images/`; admin assets live in `public/`.
- Existing `logo.png` fallbacks use the full emblem. Platform root `logo.png`
  also serves the structured-data references already in the layouts.
- Preserve color; do not apply monochrome inversion filters to these images.
- Tenant logo overrides and compact icons remain independent.

Details and verification: `docs/superpowers/specs/RESUME-logo-update.md`.

Since 2026-12-11, the admin app presents Arcetrix Core branding. Its public
wordmark pairs the Arcetrix company mark with the company name. Admin chrome,
authentication and POS controls use those assets. Tenant logo overrides and
customer-facing DrinksHarbour branding keep their own assets. See
`client/apps/admin/README.md` for the admin asset map.

The dashboard, launcher and POS chrome use the supplied red-on-white 192px
Arcetrix PNG at `/arcetrix-mark-white.png`. This new path refreshes optimized
thumbnails for sessions that loaded the earlier mark.
Keep `/arcetrix-mark.png` available with identical bytes so Webpack can resolve
the previous static import during hot reload.
