# Product artwork

The product pages use transparent 1280 × 896 WebP images. The Three.js scene files in this directory only run during artwork production. Keep the Core screen captures masked when refreshing the textures.

## Render a fresh set

From the Arcetrix app directory, use esbuild and a temporary directory. Run this in a shell with esbuild available on PATH.

```sh
preview=$(mktemp -d)
esbuild studio/render.mjs --bundle --global-name=studio --outfile="$preview/studio.js"
for dir in core websites models hdri; do
  ln -s "$PWD/public/$dir" "$preview/$dir"
done
cat > "$preview/index.html" <<'HTML'
<!doctype html>
<body>
<script src="studio.js"></script>
<script>
studio.render({
  pos: "/core/screenshots/pos.png",
  inventory: "/core/screenshots/inventory.png",
  analytics: "/core/screenshots/analytics.png",
  showroom: "/websites/showroom.jpg"
}).then(() => {
  for (const img of Array.from(document.images)) {
    const link = document.createElement("a");
    link.href = img.src;
    link.download = img.id + ".webp";
    img.width = 480;
    img.replaceWith(link);
    link.append(img);
  }
});
</script>
HTML
python3 -m http.server --bind 127.0.0.1 --directory "$preview" 8080
```

Open http://127.0.0.1:8080 in a WebGL-capable Chromium browser. Click each image to download it. Review the transparent edges, shadows, screen masks and framing before copying the approved files to `public/art/studio/`. After building the site, run `node --test tests/showcases.test.mjs` to check scene coverage and dimensions.
