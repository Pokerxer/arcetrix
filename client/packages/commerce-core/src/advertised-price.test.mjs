// Run with:  npm test   (node --experimental-strip-types --test src/*.test.mjs)
import { strict as assert } from 'node:assert';
import { test } from 'node:test';

import { advertisedPriceOf } from './advertised-price.ts';
import { sizeVolumeMl, volumeFromLabel } from './size-volume.ts';

/** Shapes a product the way /api/products* card payloads do. */
const product = (vendors) => ({ availableAt: vendors });

const vendor = (sizes) => ({ sizes });

const size = (_id, label, stock, price, extra = {}) => ({
  _id,
  size: label,
  stock,
  pricing: { websitePrice: price, currencySymbol: '₦' },
  ...extra,
});

// ── size-volume.ts ────────────────────────────────────────────────────────────

test('parses cl/ml/L labels, prefixed can labels, and prefers numeric fields', () => {
  assert.equal(volumeFromLabel('70cl'), 700);
  assert.equal(volumeFromLabel('1.5L'), 1500);
  assert.equal(volumeFromLabel('can-440ml'), 440);
  assert.equal(volumeFromLabel('750 ml'), 750);
  assert.equal(volumeFromLabel('pack-6'), null);
  assert.equal(sizeVolumeMl({ volumeMl: 700, size: '20cl' }), 700);
  assert.equal(sizeVolumeMl({ volume: 750 }), 750);
  assert.equal(sizeVolumeMl({ size: '35cl' }), 350);
  assert.equal(sizeVolumeMl(null), null);
});

// ── advertised-price.ts ──────────────────────────────────────────────────────

test('advertises the lowest purchasable price with its bottle size and "From"', () => {
  // Jameson Original, audit 2026-12-04: 20cl ₦8,200 / 70cl ₦26,000 / 450cl ₦172,000.
  const offer = advertisedPriceOf(product([
    vendor([
      size('s450', '450cl', 3, 172000),
      size('s20', '20cl', 40, 8200),
      size('s70', '70cl', 12, 26000),
    ]),
  ]));
  assert.deepEqual(
    { price: offer.price, label: offer.sizeLabel, isFrom: offer.isFrom, id: offer.sizeId },
    { price: 8200, label: '20cl', isFrom: true, id: 's20' },
  );
  assert.equal(offer.currencySymbol, '₦');
});

test('single-price variants drop the "From" but keep a size qualifier', () => {
  const offer = advertisedPriceOf(product([
    vendor([size('s1', '70cl', 5, 26000), size('s2', '70cl', 0, 26000)]),
  ]));
  assert.equal(offer.price, 26000);
  assert.equal(offer.isFrom, false);
  // When every variant costs the same, the qualifier names the bottle the
  // product page opens on (the standard/default size).
  assert.equal(offer.sizeLabel, '70cl');
});

test('equal-priced bottles keep the chosen standard bottle’s price metadata', () => {
  const offer = advertisedPriceOf(product([
    vendor([
      size('s20', '20cl', 5, 26000, {
        pricing: { websitePrice: 26000, originalWebsitePrice: 30000, currencySymbol: '$' },
      }),
      size('s70', '70cl', 5, 26000, { isDefault: true }),
    ]),
  ]));

  assert.deepEqual(offer, {
    price: 26000, originalPrice: null, sizeLabel: '70cl', sizeId: 's70', isFrom: false, currencySymbol: '₦',
  });
});

test('equal-priced bottles prefer the page’s purchasable representative offer', () => {
  const offer = advertisedPriceOf({
    shoppingOffer: { sizeId: 's70' },
    availableAt: [
      vendor([size('s20', '20cl', 5, 26000, { isDefault: true })]),
      vendor([size('s70', '70cl', 5, 26000)]),
    ],
  });

  assert.equal(offer.sizeId, 's70');
  assert.equal(offer.sizeLabel, '70cl');
  assert.equal(offer.isFrom, false);
});

test('sold-out sizes are not advertised while a purchasable one exists', () => {
  const offer = advertisedPriceOf(product([
    vendor([size('s20', '20cl', 0, 8200), size('s70', '70cl', 12, 26000)]),
  ]));
  assert.equal(offer.price, 26000);
  assert.equal(offer.sizeLabel, '70cl');
  assert.equal(offer.isFrom, false);
});

test('sold-out sizes are not advertised while a purchasable one exists — "From" over purchasable prices', () => {
  const offer = advertisedPriceOf(product([
    vendor([size('s20', '20cl', 0, 8200), size('s70', '70cl', 12, 26000), size('s1', '1L', 2, 40000)]),
  ]));
  assert.equal(offer.price, 26000);
  assert.equal(offer.isFrom, true);
});

test('out_of_stock availability is excluded even with a positive stock field', () => {
  const offer = advertisedPriceOf(product([
    vendor([size('s20', '20cl', 9, 8200, { availability: 'out_of_stock' }), size('s70', '70cl', 2, 26000)]),
  ]));
  assert.equal(offer.price, 26000);
});

test('a discounted advertised size carries its pre-discount price for the strikethrough', () => {
  const offer = advertisedPriceOf(product([
    vendor([size('s20', '20cl', 40, 8200, { pricing: { websitePrice: 8200, originalWebsitePrice: 9000, currencySymbol: '₦' } })]),
  ]));
  assert.equal(offer.originalPrice, 9000);
});

test('no purchasable sizes → falls back to listed prices, cheapest first', () => {
  const offer = advertisedPriceOf(product([
    vendor([size('s450', '450cl', 0, 172000), size('s20', '20cl', 0, 8200)]),
  ]));
  assert.equal(offer.price, 8200);
  assert.equal(offer.isFrom, true);
});

test('a payload with no prices at all reports null, never ₦0', () => {
  const offer = advertisedPriceOf(product([vendor([{ size: '70cl', stock: 3, pricing: {} }])]));
  assert.equal(offer.price, null);
  assert.equal(offer.sizeLabel, null);
  assert.equal(advertisedPriceOf(null).price, null);
});
