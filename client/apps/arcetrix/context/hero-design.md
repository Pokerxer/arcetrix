---
name: hero-design
description: Interactive Arcetrix channel model and static renders
type: context
updated: 2026-12-18
---

# The Core channel diagram

The homepage and About page show the same isometric scene. Orders travel from a branded site, a shop till and the DrinksHarbour marketplace into Core. Red dots represent outgoing stock updates. The four labels are ordinary links and remain usable without WebGL or JavaScript.

## Source map

| Location in src/components | Responsibility |
| --- | --- |
| hero-layout.ts | Channel positions, plinth dimensions, mark, label destinations, camera projection and order paths |
| hero-models.ts | Core housing, printed logo, light seams, circular plinths, shop window and awning, till furniture and bottle tray |
| hero-assets.ts | Load and fit the compressed GLBs and HDR environment. Preserve the quantised node scale when sizing bottles. |
| hero-scene.ts | Orthographic camera, reflections, shadows, pointer response, label projection, animation and disposal |
| HeroArt.tsx and hero-art.module.css | Accessible description, channel links, legend, pause control and responsive spacing |
| HeroPoster.tsx | First frame served from public/art/core-channels.webp |

The register, bottles, parcels and studio lighting use the [existing CC0 assets](../public/models/CREDITS.md). Keep the three models and environment paths in sync with the asset list. The mark comes from the same SVG path as the header.

## Rendering and motion

The canvas uses the 16.4 by 13.2 view. Keep the CSS aspect ratio and poster proportional. The default poster is a transparent WebP of the first frame at 1640 by 1320. Render it at the initial time with no pointer input. Capture the canvas in the first ready callback, before the next animation frame. Refresh it after any substantial camera, material or model change.

The individual 384 by 384 renders under public/art use the same lighting. For each channel isolate its platform and station, hide the rings, paths and moving objects, then centre the camera on its position with a view offset of (20, 16, 20). Use orthographic half-width 2.36 and target height 0.76 for channels, 2.93 and 0.63 for Core. The flow, offerings and pricing cards use these static assets and need no additional renderer.

For reduced motion the initial render stays on the poster. Animation pauses offscreen, on hidden tabs and when explicitly paused. WebGL or loading errors retain the poster. Check phone and desktop layouts, keyboard focus, links, context loss and recovery after scene changes.

Run `node --experimental-strip-types --test tests/hero-layout.test.mjs` in the app directory to check the paths, anchors and exported files.
