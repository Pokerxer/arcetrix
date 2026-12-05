# 3D asset credits

All assets are from [Poly Haven](https://polyhaven.com) and released under
**CC0 1.0** (public domain, no attribution required; credited here anyway).
Downloaded 2026-12-04 at 1k texture resolution, then compressed for the web.

| File in `public/` | Poly Haven asset | Source | Shipped size |
|---|---|---|---|
| `models/cash-register.glb` | Cash Register 01 | https://polyhaven.com/a/CashRegister_01 | 221 KB |
| `models/wine-bottles.glb` | Wine Bottles 01 | https://polyhaven.com/a/wine_bottles_01 | 327 KB |
| `models/cardboard-box.glb` | Cardboard Box 01 | https://polyhaven.com/a/cardboard_box_01 | 175 KB |
| `hdri/monochrome-studio-03-512.hdr` | Monochrome Studio 03 (HDRI) | https://polyhaven.com/a/monochrome_studio_03 | 512 KB |

Licence: https://polyhaven.com/license (CC0).

## How they were processed

- Models: glTF 1k from `https://api.polyhaven.com/files/<id>`, then
  `gltf-transform optimize <in>.gltf <out>.glb --compress meshopt --texture-compress webp --texture-size 512 --simplify false`
  (gltf-transform CLI v4.5, run outside the repo). The bottles were also given
  `--join false --flatten false`, so each bottle stays its own named node
  (`wine_bottles_01_bordeaux`, `_alsace`, `_burgundy`, `_champagne`).
  Raw 7.2 MB → 0.72 MB.
- HDRI: the 1k `.hdr` (1024×512) was box-filtered to 512×256 and written as flat RGBE.
  1.5 MB → 0.5 MB (about 0.3 MB with gzip).

Loading them needs `GLTFLoader` with `MeshoptDecoder` and `HDRLoader`. See
`src/components/hero-scene.ts` and `context/hero-design.md`.
