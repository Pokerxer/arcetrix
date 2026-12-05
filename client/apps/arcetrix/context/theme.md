---
name: theme
description: Site theme decision ("dark Core" band over a paper page) and the CSS tokens that implement it.
type: context
---

# Theme — "dark Core" (now Core red)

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
