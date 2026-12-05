---
name: hero-design
description: Design decisions for the homepage hero diagram (3D scene, fallback drawing, labels) and how its files fit together.
type: context
---

# Hero design — "One workspace. Every channel."

Decided 2026-12-04. Replaced the earlier abstract copper knot, which said nothing
about the business.

## Concept

The hero visual is a **live diagram of the product**, not decoration. It shows the
ownership split from [company.md](company.md):

| Element | Represents | Form |
|---|---|---|
| Dark maroon stacked slabs, pale-pink seams (centre) | **Arcetrix Core**, behind the scenes | Ink-coloured, the only dark object |
| Floating browser window (back) | **Your website**, the client's brand | Paper panel, pink hero block |
| Counter + cash register (front left) | **Shop POS**, in store | Paper counter, real register model |
| Bottle cluster (front right) | **DrinksHarbour** marketplace | Four real glass wine/champagne bottles |
| Pink parcels travelling inward | Orders coming in | Real cardboard boxes tinted pale pink (`#fca5a5`); seams glow when one reaches Core |
| Ink dots travelling outward | Stock updates going out | |

- **True isometric, orthographic camera.** It reads as a technical drawing. Motion is
  limited to slow sway, mouse parallax, and the parcels.
- Colours are the site tokens only (`--ink`, `--paper`, `--accent`), Core-red version; see `TONES`. Orders are pale-pink parcels.
- Labels are HTML, not WebGL text: sharp, styled with the site's type, and
  re-projected each frame to follow the sway.
- The desktop headline was reduced to `clamp(60px, 7.2vw, 128px)` so it sits on three
  lines and the buttons stay above the fold at 1440×900.

## Realism pass (2026-12-04)

Real CC0 models and lighting from Poly Haven replaced the hand-built till, bottles and
order cubes. Core and the browser window stay hand-built: they are the brand objects and
should read as designed, not photographed.

| Asset | Used for | Weight |
|---|---|---|
| `public/models/cash-register.glb` | Shop POS till (on a hand-built counter) | 221 KB |
| `public/models/wine-bottles.glb` | DrinksHarbour bottles (4 named nodes) | 327 KB |
| `public/models/cardboard-box.glb` | Order parcels (6 clones, tinted `#ff6a33`) | 175 KB |
| `public/hdri/monochrome-studio-03-512.hdr` | Soft studio reflections (PMREM) | 512 KB |

About 1.24 MB in total, fetched only after the page is up (with the scene chunk).
Sources, licence and the compression commands: `public/models/CREDITS.md`.

How it loads and looks:

- `GLTFLoader` + `MeshoptDecoder` (geometry is meshopt-compressed, textures WebP 512 px),
  `HDRLoader` → `PMREMGenerator.fromEquirectangular` as `scene.environment`
  (replaces RoomEnvironment). The equirect texture is kept so the environment can be
  rebuilt after a WebGL context loss.
- **The SVG poster stays up until all four assets have loaded**; if any fail, it stays.
- Bottle glass is the model's own `KHR_materials_transmission` material, given
  `ior 1.5` and `thickness 0.18`. Core is satin anodised ink (physical, clearcoat);
  paper surfaces get a light lacquer; the browser screen is glossy.
- Shadows: one key light with `PCFShadowMap` and `shadow.radius = 5` (PCFSoft was
  removed in three r18x), plus soft radial "contact shadow" planes under every object.
  The floating window casts no map shadow (a thin panel gives a hard line).
- Sizes come from `hero-layout.ts`: `REGISTER.height`, `BOTTLE_HEIGHT` (tallest bottle,
  one shared scale), `PARCEL_SIZE`, and `BOTTLES[].node`/`offset`. `fit()` scales a
  model by its bounding box and sets its base on y = 0.
- Gotcha: meshopt quantisation stores a scale on each node. Multiply node scales,
  never overwrite them (`setScalar` made the bottles about 5× too big).

The hero now sits on the dark ink band; see [theme.md](theme.md) for the tones the
scene uses on that ground.

## Files

- `src/components/hero-layout.ts` holds **all positions, sizes and label text.**
  Change the layout here, never inside the scene or the drawing.
- `src/components/hero-scene.ts` is the Three.js scene, loaded on demand. It loads the models listed in `ASSETS`.
- `src/components/HeroPoster.tsx` is the static isometric SVG of the same layout. It
  is the server-rendered image, the fallback when WebGL is unavailable, and the
  loading state.
- `src/components/HeroArt.tsx` holds the stage, labels, key, and the pause control.
- `src/components/hero-art.module.css` sets the stage `aspect-ratio`, which **must match
  `VIEW`** (16.4 × 13.2) or the labels drift from the 3D anchors.

## Accessibility

- `role="img"` with a sentence describing the flow (`ARIA_DESCRIPTION`); labels are
  `aria-hidden` because the description covers them.
- Reduced motion: renders one static frame, and the pause button is hidden.
- Pause or play button for everyone else. The animation also stops off-screen and in
  background tabs.

## Leftovers

- `public/art/arcetrix-sculpture.webp` (old copper-knot poster) is no longer used.
  Delete it once you're sure it isn't wanted.
