/**
 * occasion-service-images.js
 *
 * Gives the four /occasions service products (seed-occasion-service-products.js)
 * a product image, so the cart, cart drawer and checkout show a picture
 * instead of the grey placeholder. The art is drawn here as SVG in the brand
 * colours (#fff8ec cream, #7c1d1d wine, #163a30 green), rendered to an
 * 800×800 PNG with sharp and uploaded to Cloudinary (drinksharbour/products/
 * services). One image per product; a product that already has images is
 * left alone unless FORCE=1.
 *
 *   node scripts/occasion-service-images.js              # dry run: writes PNGs to OUT_DIR only
 *   APPLY=1 node scripts/occasion-service-images.js      # upload + set Product.images
 *   OUT_DIR=/some/dir …                                  # where the dry run writes (default: os tmpdir)
 */
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const fs = require('fs');
const os = require('os');
const path = require('path');
const sharp = require('sharp');
const mongoose = require('mongoose');

const CREAM = '#fff8ec';
const WINE = '#7c1d1d';
const GREEN = '#163a30';
const ICE = '#dbeef5';
const ICE_EDGE = '#9cc7d8';

const frame = body => `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800">
  <rect width="800" height="800" fill="${CREAM}"/>
  <circle cx="400" cy="410" r="300" fill="#ffffff"/>
  ${body}
</svg>`;

const ART = {
  // A tied bag of ice cubes.
  'event-ice-bag': frame(`
    <path d="M300 250 L500 250 L560 610 Q560 640 530 640 L270 640 Q240 640 240 610 Z" fill="${ICE}" stroke="${ICE_EDGE}" stroke-width="8"/>
    <path d="M350 250 Q400 200 450 250" fill="none" stroke="${WINE}" stroke-width="14" stroke-linecap="round"/>
    <rect x="330" y="232" width="140" height="26" rx="13" fill="${WINE}"/>
    <g fill="#ffffff" stroke="${ICE_EDGE}" stroke-width="6">
      <rect x="290" y="470" width="80" height="80" rx="12" transform="rotate(-8 330 510)"/>
      <rect x="385" y="490" width="80" height="80" rx="12" transform="rotate(6 425 530)"/>
      <rect x="455" y="440" width="70" height="70" rx="12" transform="rotate(-12 490 475)"/>
      <rect x="340" y="390" width="72" height="72" rx="12" transform="rotate(10 376 426)"/>
      <rect x="425" y="360" width="64" height="64" rx="12" transform="rotate(-4 457 392)"/>
    </g>
    <text x="400" y="330" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="46" font-weight="700" fill="${GREEN}">5kg</text>`),
  // A chest cooler with lid, handle and side grips.
  'event-chest-cooler-hire': frame(`
    <rect x="170" y="360" width="460" height="250" rx="28" fill="${GREEN}"/>
    <rect x="150" y="300" width="500" height="80" rx="24" fill="${WINE}"/>
    <rect x="330" y="262" width="140" height="30" rx="15" fill="none" stroke="${WINE}" stroke-width="14"/>
    <rect x="130" y="430" width="40" height="70" rx="12" fill="${WINE}"/>
    <rect x="630" y="430" width="40" height="70" rx="12" fill="${WINE}"/>
    <rect x="210" y="410" width="380" height="14" rx="7" fill="#ffffff" opacity="0.25"/>
    <g fill="${ICE}" stroke="${ICE_EDGE}" stroke-width="5">
      <rect x="240" y="470" width="60" height="60" rx="10" transform="rotate(-8 270 500)"/>
      <rect x="320" y="490" width="60" height="60" rx="10" transform="rotate(6 350 520)"/>
    </g>
    <text x="510" y="545" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="44" font-weight="700" fill="${CREAM}">6ft</text>`),
  // A server holding a tray of glasses.
  'event-server': frame(`
    <circle cx="360" cy="250" r="70" fill="${GREEN}"/>
    <path d="M250 640 L250 430 Q250 340 360 340 Q470 340 470 430 L470 640 Z" fill="${GREEN}"/>
    <path d="M330 345 L360 400 L390 345 Z" fill="#ffffff"/>
    <path d="M345 365 L360 385 L375 365 L360 375 Z" fill="${WINE}"/>
    <path d="M460 420 Q560 420 560 360" fill="none" stroke="${GREEN}" stroke-width="44" stroke-linecap="round"/>
    <rect x="480" y="330" width="200" height="16" rx="8" fill="${WINE}"/>
    <g fill="none" stroke="${WINE}" stroke-width="8" stroke-linejoin="round">
      <path d="M510 230 L560 230 L555 300 Q535 315 515 300 Z" fill="#ffe9c2"/>
      <path d="M600 215 L650 215 Q650 275 625 285 L625 325 M600 328 L650 328" fill="none"/>
      <path d="M600 215 L650 215 Q650 275 625 285 Q600 275 600 215 Z" fill="#f3c6c6"/>
    </g>`),
  // A cocktail glass and a mocktail tumbler.
  'event-cocktail-service-per-guest': frame(`
    <g stroke="${WINE}" stroke-width="10" stroke-linejoin="round" stroke-linecap="round">
      <path d="M190 270 L410 270 L300 420 Z" fill="#f3c6c6"/>
      <path d="M300 420 L300 590 M230 600 L370 600" fill="none"/>
      <path d="M445 330 L615 330 L595 600 L465 600 Z" fill="#ffe9c2"/>
    </g>
    <circle cx="410" cy="262" r="36" fill="#b7d77a" stroke="${GREEN}" stroke-width="8"/>
    <path d="M410 230 L410 294 M378 262 L442 262" stroke="${GREEN}" stroke-width="5"/>
    <path d="M560 250 L520 560" stroke="${GREEN}" stroke-width="14" stroke-linecap="round"/>
    <g fill="#ffffff" stroke="${ICE_EDGE}" stroke-width="5">
      <rect x="475" y="400" width="50" height="50" rx="8" transform="rotate(-10 500 425)"/>
      <rect x="530" y="450" width="46" height="46" rx="8" transform="rotate(8 553 473)"/>
    </g>`),
};

const ALT = {
  'event-ice-bag': 'A 5kg bag of ice cubes for an event',
  'event-chest-cooler-hire': 'A 6ft chest cooler for hire at an event',
  'event-server': 'A server carrying a tray of drinks',
  'event-cocktail-service-per-guest': 'A cocktail and a mocktail served at an event',
};

async function main() {
  const apply = process.env.APPLY === '1';
  const force = process.env.FORCE === '1';
  const outDir = process.env.OUT_DIR || path.join(os.tmpdir(), 'occasion-service-images');
  fs.mkdirSync(outDir, { recursive: true });

  const pngs = {};
  for (const [slug, svg] of Object.entries(ART)) {
    pngs[slug] = await sharp(Buffer.from(svg)).png().toBuffer();
    fs.writeFileSync(path.join(outDir, `${slug}.png`), pngs[slug]);
  }
  console.log(`Rendered ${Object.keys(pngs).length} PNGs → ${outDir}`);
  if (!apply) { console.log('Dry run — set APPLY=1 to upload and attach.'); return; }

  const { uploadImage } = require('../services/cloudinary.service');
  const Product = require('../models/Product');
  await mongoose.connect(process.env.MONGODB_URI || process.env.MONGO_URI);
  for (const [slug, png] of Object.entries(pngs)) {
    const product = await Product.findOne({ slug }).select('_id images').lean();
    if (!product) { console.log(`SKIP ${slug}: no product with this slug`); continue; }
    // An image without a url (none should exist) does not count as having one.
    const usable = (product.images || []).filter(image => image && image.url);
    if (usable.length && !force) { console.log(`SKIP ${slug}: already has ${usable.length} image(s)`); continue; }
    const up = await uploadImage(png, { folder: 'products/services', tags: ['occasion-service'] });
    // uploadImage resolves { url, publicId, format, width, height, size, thumbnail }.
    if (!up || !up.url) throw new Error(`Upload for ${slug} returned no url`);
    const image = { url: up.url, alt: ALT[slug], isPrimary: true, order: 0, publicId: up.publicId, thumbnail: up.thumbnail,
      resourceType: 'image', format: up.format, width: up.width, height: up.height, size: up.size, uploadedAt: new Date() };
    await Product.updateOne({ _id: product._id }, { $set: { images: [image] } });
    console.log(`SET ${slug} → ${up.url}`);
  }
  await mongoose.disconnect();
}

main().catch(error => { console.error(error); process.exit(1); });
