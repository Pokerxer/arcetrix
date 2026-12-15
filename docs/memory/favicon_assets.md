# Website favicon assets

Updated 2026-09-08 from user-supplied `/Users/mac/Downloads/favicon_io 2`.
Both platform and admin route their favicon through `src/app/favicon.ico`.
Root layout metadata points to public 16px/32px PNGs and the Apple touch icon.
Platform Android icons are referenced by `public/site.webmanifest`.
Admin POS manifest and install icons remain separate from website favicons.
See `docs/superpowers/specs/RESUME-favicon-update.md` for verification.

Since 2026-12-11, admin browser, Apple and POS installation icons use the
Arcetrix company mark. Its manifest identifies the installed app as
Arcetrix Core POS. The marketplace uses the DrinksHarbour favicon set.

The admin now uses the red-on-white assets from `favicon_io (1).zip`. The
layout declares `/arcetrix-favicon.ico?v=white` at 16px, 32px and 48px.
The identical fallback `/favicon.ico` is also in admin `public/`. The supplied
Apple and Android PNGs serve touch and POS installation icons.
