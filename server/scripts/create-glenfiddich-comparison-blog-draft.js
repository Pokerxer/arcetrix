// Manual editorial blog draft: Glenfiddich 12 vs 15 vs 18 vs 21 comparison.
// No AI-provider call is made by this script.
// Usage: cd server && node scripts/create-glenfiddich-comparison-blog-draft.js
'use strict';

require('dotenv').config();
const mongoose = require('mongoose');
const { connectDB } = require('../config/db');
const BlogPost = require('../models/BlogPost');
const { computeReadTime, dedupeSlug, sanitizeContentBlocks, slugify } = require('../services/blog.helpers');
const { buildExternalLinkRecords } = require('../services/blog.links');

const AUTHOR = {
  name: 'DrinksHarbour Editorial Team',
  role: 'Drinks & Lifestyle Editors',
  bio: 'Our editorial team helps Nigerian shoppers choose, serve and enjoy original drinks with practical guides for every occasion.',
};

const POSTS = [
  {
    title: 'Glenfiddich 12 vs 15 vs 18 vs 21: Which Is Best?',
    category: 'Spirits Guide',
    tags: ['Whisky', 'Glenfiddich', 'Scotch', 'Single Malt', 'Buying Guide', 'Nigeria'],
    excerpt: 'Comparing Glenfiddich 12, 15, 18 and 21 Year Old? This guide breaks down taste, casks, price in Nigeria and the best bottle for your occasion.',
    image: 'https://images.unsplash.com/photo-1569529465841-dfecdab7503b?w=1200&q=80',
    imageAlt: 'Whisky tasting glasses arranged for a single malt comparison',
    seo: {
      metaTitle: 'Glenfiddich 12 vs 15 vs 18 vs 21: Which to Buy?',
      metaDescription: 'Compare Glenfiddich 12, 15, 18 and 21 by taste, casks, age and Nigerian price. Find the best Glenfiddich for beginners, gifting or sipping.',
    },
    content: [
      {
        type: 'p',
        text: 'Glenfiddich is one of the most recognisable names in single malt Scotch, and the 12, 15, 18 and 21 Year Old bottles are often the ones Nigerian shoppers compare first. The right choice depends on what you want from the glass: a smooth introduction, a richer sherry-led pour, a refined gift, or a celebration bottle with a rum-cask finish.',
      },
      {
        type: 'p',
        text: 'This guide compares the four expressions by flavour, cask maturation, drinking occasion and approximate Nigerian pricing. Prices move with exchange rates, importer costs and retailer stock, so treat any NGN figure below as a snapshot to verify before you buy.',
      },
      {
        type: 'tip',
        text: 'Glenfiddich is an alcoholic drink for adults aged 18 and over. Please drink responsibly.',
      },
      {
        type: 'h2',
        text: 'Quick comparison: Glenfiddich 12, 15, 18 and 21',
      },
      {
        type: 'ul',
        items: [
          'Glenfiddich 12 Year Old: 40% ABV, matured in American and European oak. Fresh pear, light oak and butterscotch. Best for beginners and easy sipping.',
          'Glenfiddich 15 Year Old Solera: 40% ABV, matured in sherry, bourbon and new oak casks, then married in a Solera Vat. Honey, dried fruit and warm spice. Best value step up.',
          'Glenfiddich 18 Year Old Small Batch Reserve: 18 years, ABV varies by market (check the bottle label). Oloroso sherry and American oak, married in small batches. Baked apple, dried fruit and oak. Best premium gift.',
          'Glenfiddich 21 Year Old Gran Reserva: 40% ABV, 21 years in oak with a Caribbean rum cask finish. Toffee, fig, banana, ginger and warm spice. Best for milestones.',
        ],
      },
      {
        type: 'h2',
        text: 'Glenfiddich 12 Year Old: the easiest place to start',
      },
      {
        type: 'p',
        text: 'Glenfiddich 12 is the distillery\'s flagship single malt and the bottle most people meet first. It is matured in American and European oak, with the familiar Speyside profile of fresh pear, light fruit, butterscotch and gentle oak. At 40% ABV, it sits comfortably as a neat pour, with a splash of water, or in a simple highball.',
      },
      {
        type: 'p',
        text: 'If you are buying your first single malt, or you want a bottle that most guests will recognise and enjoy, the 12 Year Old is the safest starting point. It is also the most accessible price in the range, which makes it useful for casual gifting and home-bar stocking.',
      },
      {
        type: 'h2',
        text: 'Glenfiddich 15 Year Old Solera: more depth without going luxury',
      },
      {
        type: 'p',
        text: 'The 15 Year Old is where Glenfiddich starts to feel more layered. It is matured in sherry, bourbon and new oak casks, then married in the distillery\'s Solera Vat. The Solera Vat keeps whisky from previous batches in the mix, which helps create a consistent, rich character over time.',
      },
      {
        type: 'p',
        text: 'On the palate, expect honey, vanilla fudge, dried fruit and warm spice. Compared with the 12, it has more sweetness and depth, but it still stays approachable. For many drinkers, the 15 offers the clearest jump in flavour for the extra money.',
      },
      {
        type: 'h2',
        text: 'Glenfiddich 18 Year Old Small Batch Reserve: refined and gift-ready',
      },
      {
        type: 'p',
        text: 'Glenfiddich 18 Year Old Small Batch Reserve is built for drinkers who want maturity and polish. After at least 18 years in Spanish Oloroso wood and American oak, the casks are married in small batches. The result is a calmer, more refined whisky with baked apple, dried fruit, candy peel, oak and cinnamon notes.',
      },
      {
        type: 'p',
        text: 'One detail worth checking before purchase is ABV. Some markets bottle the 18 Year Old at 40%, while the US listing shows 43%. The label on the bottle you are buying is the right source for that market-specific detail. As a gift, the 18 carries a clear premium signal without reaching the price of the 21.',
      },
      {
        type: 'h2',
        text: 'Glenfiddich 21 Year Old Gran Reserva: the celebration bottle',
      },
      {
        type: 'p',
        text: 'Glenfiddich 21 Year Old Gran Reserva is the luxury expression in this comparison. It spends 21 years maturing in oak, then finishes in Caribbean rum casks. That finishing period gives it a distinctive profile: rich toffee, fig, banana, vanilla sweetness, ginger and a long warming finish.',
      },
      {
        type: 'p',
        text: 'The name matters here. You may see older references to "21 Year Old Reserva Rum Cask Finish" or earlier market naming. The current expression is widely presented as Gran Reserva. If you are buying for a milestone, check the exact bottle name and packaging on the listing so the gift matches what you expect.',
      },
      {
        type: 'h2',
        text: 'Approximate prices in Nigeria',
      },
      {
        type: 'p',
        text: 'Nigerian retail prices change often, so use these as a starting point rather than a fixed quote. On Naija Liquor, checked on 24 November 2026, 70cl listings were around ₦62,000 for Glenfiddich 12, ₦90,000 for Glenfiddich 15, ₦140,000 for Glenfiddich 18 and ₦360,000 for Glenfiddich 21. Always confirm the current price, bottle size and ABV on the product page before checkout.',
      },
      {
        type: 'ul',
        items: [
          'Glenfiddich 12: around ₦62,000 for 70cl (Naija Liquor, 24 November 2026).',
          'Glenfiddich 15: around ₦90,000 for 70cl (Naija Liquor, 24 November 2026).',
          'Glenfiddich 18: around ₦140,000 for 70cl (Naija Liquor, 24 November 2026).',
          'Glenfiddich 21 Gran Reserva: around ₦360,000 for 70cl (Naija Liquor, 24 November 2026).',
        ],
      },
      {
        type: 'h2',
        text: 'Which Glenfiddich is best?',
      },
      {
        type: 'p',
        text: 'There is no single best bottle for every drinker. The best Glenfiddich is the one that fits the person, the moment and the budget.',
      },
      {
        type: 'ul',
        items: [
          'Best for beginners: Glenfiddich 12 Year Old. It is smooth, familiar and easy to enjoy.',
          'Best value upgrade: Glenfiddich 15 Year Old Solera. It brings more depth and character for a moderate step up in price.',
          'Best premium gift: Glenfiddich 18 Year Old Small Batch Reserve. It feels special, mature and polished.',
          'Best for milestones: Glenfiddich 21 Year Old Gran Reserva. It is the statement bottle, with a rum-cask finish that suits celebrations.',
        ],
      },
      {
        type: 'h2',
        text: 'How to choose before you buy',
      },
      {
        type: 'p',
        text: 'Start with the occasion. For a first bottle or casual home bar, the 12 makes sense. For a whisky drinker who already knows the basics, the 15 usually feels like a meaningful upgrade. If you are buying a birthday, promotion or thank-you gift, the 18 looks and tastes the part. For weddings, major anniversaries or a once-a-year splurge, the 21 Gran Reserva is the celebratory choice.',
      },
      {
        type: 'p',
        text: 'You can also compare by flavour preference. Choose 12 for fresh fruit and light oak, 15 for honey and dried fruit, 18 for refined oak and sherry depth, or 21 for tropical sweetness and spiced rum-cask character. If you are shopping for someone else, a bottle with a style they already enjoy is usually better than chasing the highest age statement.',
      },
      {
        type: 'tip',
        text: 'Pro tip: Serve single malt at room temperature in a tulip glass or whisky tumbler. A few drops of water can open up aroma, especially in richer expressions like the 15 and 18.',
      },
      {
        type: 'p',
        text: 'Ready to compare bottles? Browse the [spirits collection](/categories/spirits) on DrinksHarbour, or [shop drinks online](/shop) and check the current listing details before you order. Every alcoholic product on DrinksHarbour is intended for adults aged 18 and over.',
      },
    ],
  },
];

async function main() {
  await connectDB();
  const created = [];
  const updated = [];
  for (const source of POSTS) {
    const base = slugify(source.title);
    const existing = await BlogPost.find({ slug: new RegExp(`^${base}(-\\d+)?$`) }).select('slug').lean();
    const slug = dedupeSlug(base, existing.map((p) => p.slug));
    const content = sanitizeContentBlocks(source.content);
    const data = {
      ...source,
      slug,
      author: AUTHOR,
      content,
      readTime: computeReadTime(content),
      status: 'draft',
      featured: false,
      externalLinks: buildExternalLinkRecords(content),
      linksCheckedAt: null,
      publishedAt: undefined,
    };
    const post = await BlogPost.findOneAndUpdate(
      { slug },
      { $set: data, $setOnInsert: { createdAt: new Date() } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    ).lean();
    if (post.createdAt && post.updatedAt && +post.createdAt === +post.updatedAt) created.push(post);
    else updated.push(post);
  }
  console.log(JSON.stringify({
    provider: 'manual-editorial-draft',
    created: created.map((p) => ({ id: p._id, slug: p.slug, title: p.title, status: p.status, readTime: p.readTime })),
    updated: updated.map((p) => ({ id: p._id, slug: p.slug, title: p.title, status: p.status, readTime: p.readTime })),
  }, null, 2));
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error(err.stack || err.message);
  await mongoose.disconnect().catch(() => {});
  process.exitCode = 1;
});
