// A feed price that disagrees with the storefront price is a Merchant Center
// suspension, so the feed calls the SAME canonical pricing function the
// storefront does and asserts equality here rather than recomputing.

const test   = require('node:test');
const assert = require('node:assert');

const { buildFeedItem, buildFeedXml, escapeXml } = require('../services/merchantFeed.service');
const { calculateSizePricing } = require('../utils/pricing');

const tenant  = { revenueModel: 'markup', markupPct: 20 };
const product = { _id: 'p1', name: 'Test Red', slug: 'test-red', platformMarkup: 15, images: ['https://cdn.example/a.jpg'] };
const size    = { _id: 's1', size: '750ml', costPrice: 1000, sellingPrice: 2000, stock: 10 };
const subProduct = { _id: 'sp1', name: 'Test Red 2020', images: [] };

const SITE = 'https://drinksharbour.com';

test('the fixture actually produces a price (guards the tests below)', () => {
  const p = calculateSizePricing(size, product, tenant);
  assert.ok(Number(p.finalPrice) > 0, `fixture yields finalPrice=${p.finalPrice}`);
});

test('feed price equals the storefront price from the canonical function', () => {
  const item = buildFeedItem({ product, subProduct, size, tenant, siteUrl: SITE });
  const expected = calculateSizePricing(size, product, tenant).finalPrice;
  assert.equal(item.price, `${expected.toFixed(2)} NGN`);
});

test('an item with no price is not listed', () => {
  const item = buildFeedItem({
    product, subProduct, tenant, siteUrl: SITE,
    size: { _id: 's2', size: '750ml', costPrice: 0, sellingPrice: 0, stock: 5 },
  });
  assert.equal(item, null);
});

test('an out-of-stock item is listed as out of stock, not omitted', () => {
  const item = buildFeedItem({
    product, subProduct, tenant, siteUrl: SITE,
    size: { ...size, stock: 0 },
  });
  assert.equal(item.availability, 'out_of_stock');
});

// The real database stores images as { url, alt, isPrimary }, not as plain
// strings. A string-only check silently dropped every product and produced an
// empty feed. Pin all three shapes.
test('images stored as { url } objects are found', () => {
  const item = buildFeedItem({
    product: { ...product, images: [{ url: 'https://res.cloudinary.com/x/a.jpg', alt: 'a', isPrimary: false }] },
    subProduct, size, tenant, siteUrl: SITE,
  });
  assert.equal(item.imageLink, 'https://res.cloudinary.com/x/a.jpg');
});

test('the primary image wins over the first image', () => {
  const item = buildFeedItem({
    product: {
      ...product,
      images: [
        { url: 'https://cdn.example/second.jpg', isPrimary: false },
        { url: 'https://cdn.example/main.jpg',   isPrimary: true  },
      ],
    },
    subProduct, size, tenant, siteUrl: SITE,
  });
  assert.equal(item.imageLink, 'https://cdn.example/main.jpg');
});

test('a sub-product image override beats the parent product image', () => {
  const item = buildFeedItem({
    product,
    subProduct: { ...subProduct, imagesOverride: [{ url: 'https://cdn.example/override.jpg' }] },
    size, tenant, siteUrl: SITE,
  });
  assert.equal(item.imageLink, 'https://cdn.example/override.jpg');
});

test('an item with no image is not listed — Merchant Center rejects it', () => {
  const item = buildFeedItem({
    product: { ...product, images: [] }, subProduct, size, tenant, siteUrl: SITE,
  });
  assert.equal(item, null);
});

test('the link is an absolute storefront URL', () => {
  const item = buildFeedItem({ product, subProduct, size, tenant, siteUrl: SITE });
  assert.ok(item.link.startsWith('https://drinksharbour.com/product/'), item.link);
});

test('escapeXml neutralises the five XML metacharacters', () => {
  assert.equal(escapeXml(`<a href="x">&'</a>`), '&lt;a href=&quot;x&quot;&gt;&amp;&apos;&lt;/a&gt;');
});

test('a product name containing markup cannot break the document', () => {
  const xml = buildFeedXml({
    items: [buildFeedItem({
      product: { ...product, name: 'Red <b>&</b> Bold' }, subProduct, size, tenant, siteUrl: SITE,
    })],
    siteUrl: SITE,
    title: 'DrinksHarbour',
  });
  assert.ok(!xml.includes('<b>'), 'raw markup leaked into the feed');
  assert.ok(xml.includes('Red &lt;b&gt;&amp;&lt;/b&gt; Bold'));
});

test('buildFeedXml emits a valid shell and skips nulls', () => {
  const xml = buildFeedXml({ items: [null, buildFeedItem({ product, subProduct, size, tenant, siteUrl: SITE }), null], siteUrl: SITE, title: 'DrinksHarbour' });
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(xml.includes('xmlns:g="http://base.google.com/ns/1.0"'));
  assert.equal((xml.match(/<item>/g) || []).length, 1);
  assert.ok(xml.trimEnd().endsWith('</rss>'));
});

test('an empty feed is still a valid document', () => {
  const xml = buildFeedXml({ items: [], siteUrl: SITE, title: 'DrinksHarbour' });
  assert.ok(xml.includes('</rss>'));
  assert.equal((xml.match(/<item>/g) || []).length, 0);
});
