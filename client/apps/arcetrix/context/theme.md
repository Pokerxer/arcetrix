---
name: theme
description: Site theme decision (all white with red accents, since 2026-12-08) and the CSS tokens that implement it.
type: context
---

# Theme — white with red accents

## Current presentation (2026-12-18)

Keep white surfaces, charcoal text and focused red accents. Marketing headings use a compact sans serif. The short signature phrases on the homepage and Core apps page use the existing Caveat display face in red. Keep legal and payment pages plain. The header demo link uses charcoal and the primary page action uses red.

The homepage and About page share the [interactive channel model](hero-design.md). The homepage tour uses native radio inputs and CSS to show one real, masked Core screen at a time. The diagram and the tour stay usable while JavaScript loads. Pricing cards and the channel flow reuse transparent model renders.

## Palette reference (2026-12-08)

The user felt the full Core-red band was "too much red". Three mocked directions were shown: a charcoal band, all white with red accents, and a soft blush band. The user chose **all white with red accents**. Red is kept for the logo and a few accents.

| Token / place | Value | Use |
|---|---|---|
| `--band-bg` | `linear-gradient(180deg,#ffffff,#f7f4f4)` | Header and hero band: white fading to a faint warm grey |
| `.band` tokens | `--fg #1f1a1a`, `--muted #5a5050`, `--line #e7e1e1`, `--accent`/`--accent-text`/`--button` `#b20202`, `--button-text #fff` | The band is now light, so text is dark and buttons are red |
| `--ink` / `--secondary` | `#1c1717` charcoal | Dark surfaces: featured Core offering card, homepage Core card, ownership cards, flow panel, website-preview frame, active switcher pill |
| On charcoal | text `#fff`, muted `#d9d2d2`, red tag `#f87171` (6.6:1) | Never `#b20202` small text on charcoal (too dark) |
| Header (`.glass-bar`) | `rgba(255,255,255,.9)` frosted, `#ece7e7` bottom rule | The logo mark shows red because it reads `--accent` |
| `--glass-dark` | `rgba(255,255,255,.78)`, edge `rgba(31,26,26,.1)` | Light glass for hero labels, Solutions jump cards |
| Hero 3D `TONES` | ink `#1c1717`, core `#2b2424`, line `#8f8585`, track `#ddd5d5`, accent (seams) `#e02424`; parcels cardboard `#d6b48e` | The glowing seams are the only red in the diagram. The hero Core label is charcoal with white text |
| Shadows | `rgba(28,23,23,…)` | Replaced the maroon shadows |

Where red still appears: the logo, primary buttons, `.tag`/accent text, focus rings, nav current item, link hovers, the Core-module tile tints and the 3D seams. Don't add red surfaces. If a section needs emphasis, use charcoal `--ink`.

Verified 2026-12-08: typecheck, build and test:checkout (7 pass) pass. Browser-checked at 1024px on `/`, `/core/`, `/solutions/`, `/drinksharbour/` and `/websites/`, and at 375px on `/`. A computed-contrast scan of 14 routes found no light-on-light text. The Solutions callouts it flagged were `color-mix` false positives. One real issue was fixed: the website-preview caption on charcoal. Nothing on 1024px or 375px scrolls sideways. Uncommitted.

The sections below record the **previous** red-band theme (2026-12-04). It has been superseded, and its token values no longer apply.

# History — "dark Core" (Core red), 2026-12-04

Decided 2026-12-04, out of three mocked directions (A refined editorial,
B dark Core, C three front doors). B was chosen and built.

## Idea

Arcetrix Core works behind the scenes, so the top of the page is the back office: the
header and hero sit on a full-bleed **Core-red** band (the gradient of the Core app's
home screen) with the seams of the Core model lit pale pink. Everything below the hero turns back to **paper**, which keeps the editorial feel
for the offerings and copy.

## Palette (Core red, from 2026-12-04)

Replaced the blue palette at the user's request, using the colours of the Arcetrix Core
"All Apps" screen (`client/apps/admin/src/app/shared/home/menu-home-page.tsx`).
A "restrained" variant (red only in the hero, neutral header/cards/diagram) was tried and
**undone at the user's request** — the full-red version below is the chosen one.

| Token | Value | Use |
|---|---|---|
| `--band-bg` | `radial-gradient(120% 120% at 15% 0%, #c20202, #9a0101 42%, #5e0101)` | Header + hero band ground (same gradient as the Core screen) |
| `--ink` | `#5e0101` | Solid dark surfaces (ownership cards, 3D ground tone) |
| `--accent` / `--accent-text` / `--button` (paper) | `#b20202` | Accent text, decoration and buttons on white (7.2:1 both ways) |
| `--button-hover` (paper) | `#9a0101` | Hover step |
| `--accent-lighter` | `#ffe4e6` | Tints |
| band `--fg` / `--muted` / `--accent-text` | `#ffffff` / `#fee2e2` / `#fee2e2` | Text on the band: 6.4:1 / 5.2:1 at the lightest red `#c20202` |
| band `--button` | `#ffffff` with `#9a0101` text | Primary button on the band (like the Core screen's white glass) |
| `--paper` / `--fg` (light) | `#ffffff` / `#484848` | Page and body text (9.2:1) |
| `--line` light / band | `#e3e3e3` / `rgba(255,255,255,.16)` | Borders |

`#fecaca` is only 4.4:1 at the light corner of the band, so it is never small text there
(it is used on the darker ownership cards, 9.8:1). 3D/poster tones (`TONES` in
`hero-layout.ts`): Core block deep maroon `#3d0000`, seams and parcels pale pink
`#fca5a5`, lines `#fee2e2`.

## How it is built

- Theme tokens on `:root` in `src/app/globals.css`: `--fg`, `--muted`, `--line`,
  `--button`, `--button-text`, `--button-hover` (plus `--paper`, `--ink`, `--accent`, `--accent-text`, `--secondary`).
- `.band` re-defines those tokens for the dark ground. Components read tokens, never
  hard-coded colours, so anything placed inside a `.band` adapts.
- The band is full-bleed without breaking the `.shell` width: `.band::before` paints
  `--band-bg` across `50vw` each side (`body{overflow-x:clip}` prevents sideways scroll).
- `page.tsx` uses two adjacent bands (header, then hero inside `<main>`) so the
  landmarks stay valid.
- Primary button is `--button`: `#b20202` on paper, white with red text on the band.
- Hero labels are maroon glass with light text; the Core label is solid white with red text.
- 3D scene and SVG poster read `TONES` in `hero-layout.ts`: `core` (a step lighter
  than the ground), `line` (rings, stock dots), `track`. Seams glow at 0.9 base.

## Rules

- New dark sections: wrap in `.band`; don't add one-off dark colours.
- If the hero ever moves back to paper, change `TONES.line`/`track` back to ink and
  drop the `.band` wrappers; nothing else depends on the dark ground.

## Glass

Added 2026-12-04. Styles live in the "Glass" block at the end of `src/app/globals.css`
(tokens `--glass-light`, `--glass-light-edge`, `--glass-dark`, `--glass-dark-edge`,
`--glass-blur`).

- **Header** (`.band.glass-bar`): sticky, frosted red `rgba(178,2,2,.9)`, blur 16px. The
  full-bleed background is a `::before` spanning `50vw` each side; `body{overflow-x:clip}`
  stops it causing horizontal scroll. Sections use `scroll-margin-top: var(--header-h) + 12px` so nav
  jumps land below it.
- **Hero labels and pause button** (`hero-art.module.css`): ink glass with blur over the 3D.
- **Offerings**: light frosted cards over a soft red glow (`.offerings-wrap::before`);
  lift 2px on hover.
- **Ownership cards**: dark glass with a top highlight.
- Glass only where something sits behind it to blur; don't frost flat paper.
- `prefers-reduced-transparency` falls back to solid surfaces; reduced motion drops the
  hover lift.

## Design rules

From a ui-ux-pro-max audit (2026-12-04). Its generic recommendation (navy/blue palette,
flat, light-only) was rejected because the brand palette is fixed; its UX rules were applied.
Tokens are in the "UI/UX pass" block at the end of `src/app/globals.css`.

- **Contrast (WCAG AA, measured):** see the palette table. Small text on the band is
  `#ffffff` or `#fee2e2` only; on paper, accent text is `#b20202`.
- **Type:** nothing readable below 12px except the diagram's 11px label notes (the
  figure's aria description covers them).
- **Touch:** every link and button is at least 44px tall (primary buttons 48px).
- **Motion:** colour transitions 180ms with `--ease` (expo-out); none under reduced motion.
- **Focus:** global `:focus-visible` outline in `--accent-text`, 4px offset.
- **Mobile header:** brand on row one, nav spread on row two (`--header-h` 90px); anchors
  offset by `--header-h`.
- **One primary CTA per screen** ("What we offer" in the hero).

- **Active section:** `src/components/SectionNav.tsx` (client) observes the four
  sections and sets `aria-current="location"` on the matching link; styled as accent text
  plus a 2px underline so it isn't colour alone. Nothing is marked at the top of the page.

## Previous display font rules (superseded 2026-12-18)

At the user's request, page `h1`/`h2` headings use **Caveat** at weight 700. It is a handwritten Google font, loaded with `next/font/google` in `src/app/layout.tsx` as `--font-display`. It matches the playful headings on odoo.com ([odoo-insights.md](../tasks/odoo-insights.md)). Body text, `h3` and UI elements stay in Helvetica.

- The rule is at the end of `src/app/globals.css`. It uses `!important` because module CSS sets tight negative tracking for Helvetica, which breaks a script font. `font-size-adjust: .43` makes Caveat match Helvetica's visual size. At `.5` the hero wrapped to three lines.
- Opt out with `<main className="plain-headings">`. The policy pages, checkout and 404 page use it so legal and payment text stays plain.
- The homepage hero puts a pale-pink "marker" swash under "Every channel." (`.marker` in `home.module.css`). Use it on one key phrase per page at most.
- Caveat lacks some glyphs, such as ₦. Those fall back to Helvetica per glyph.
