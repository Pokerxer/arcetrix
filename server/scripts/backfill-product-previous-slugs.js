#!/usr/bin/env node
// server/scripts/backfill-product-previous-slugs.js
//
// One purpose: record retired product slugs that Search Console reported as
// 404 (docs/seo/gsc-404-trace-2026-12-01.md) on the product that now owns the
// renamed URL, so /product/<old> 301s to /product/<new>.
//
//   node scripts/backfill-product-previous-slugs.js          # dry run (default)
//   node scripts/backfill-product-previous-slugs.js --apply  # write
//
// Safe to re-run: $addToSet. A pair is skipped when the new slug has no
// product, or when the old slug is still some product's CURRENT slug.

require('dotenv').config();
const mongoose = require('mongoose');
const Product = require('../models/Product');

// old slug → current slug. Only pairs confirmed by name in the 2026-12-01 trace.
const PAIRS = {
  'lakes-salted-caramel-vodka': 'the-lakes-salted-caramel-vodka-liqueur',
  'antinori-tignanello-toscana-2020': 'antinori-tignanello-toscana-igt-red-wine',
  'four-cousins-pinotage-2023': 'four-cousins-pinotage-red-wine-2023',
  'g-h-mumm-olympe-demi-sec': 'g-h-mumm-olympe-demi-sec-champagne',
  'glenmorangie-grand-vintage-malt-1997': 'glenmorangie-grand-vintage-malt-1997-highland-single-malt-scotch-whisky',
  'gordon-dry-gin-moringa-citrus': 'gordon-s-dry-gin-moringa-citrus-blend',
  'james-king-blended-scotch-whiskey': 'james-king-blended-scotch-whisky-special-reserve',
  'jameson-triple-distilled-irish-whiskey': 'jameson-original-triple-distilled-irish-whiskey',
  'martini-prosecco-doc': 'martini-prosecco-doc-sparkling-wine',
  'monkey-shoulder-blended-malt-scotch': 'monkey-shoulder-the-original-blended-malt-scotch-whisky',
  'pearly-bay-celebration-sparkling-white': 'pearly-bay-celebration-sweet-sparkling-wine',
  'the-macallan-double-cask-18-years': 'the-macallan-18-years-old-double-cask-collection',
  'the-macallan-whisky-15-years-double-cask': 'the-macallan-15-years-old-double-cask-collection',
  'the-macallan-sherry-oak-cask-18-years': 'the-macallan-18-years-old-sherry-oak-collection',
  'the-yamazaki-single-malt-japanese-whisky-distillers-reserve': 'the-yamazaki-distiller-s-reserve-single-malt-japanese-whisky',
  'maison-castel-ice-cuvee-demi-sec-rose': 'maison-castel-ice-cuvee-rosee-sparkling-wine',
};

(async () => {
  const apply = process.argv.includes('--apply');
  await mongoose.connect(process.env.MONGODB_URI);
  let ok = 0; let skipped = 0;
  for (const [oldSlug, newSlug] of Object.entries(PAIRS)) {
    const target = await Product.findOne({ slug: newSlug }, { slug: 1, status: 1, isPublished: 1, previousSlugs: 1 }).lean();
    const clash = await Product.exists({ slug: oldSlug });
    if (!target || clash) {
      skipped += 1;
      console.log(`SKIP  ${oldSlug} → ${newSlug}  (${!target ? 'target missing' : 'old slug still in use'})`);
      continue;
    }
    const already = (target.previousSlugs || []).includes(oldSlug);
    const live = target.status === 'approved' && target.isPublished;
    console.log(`${already ? 'HAVE' : apply ? 'SET ' : 'WOULD'} ${oldSlug} → ${newSlug}${live ? '' : '  [target not public: redirect inactive]'}`);
    if (apply && !already) await Product.updateOne({ _id: target._id }, { $addToSet: { previousSlugs: oldSlug } });
    ok += 1;
  }
  console.log(`\n${apply ? 'Applied' : 'Dry run'}: ${ok} pairs ok, ${skipped} skipped.`);
  await mongoose.disconnect();
})().catch((err) => { console.error(err); process.exit(1); });
