// Run with:  node --experimental-strip-types --test src/lib/default-variant.test.mjs
import { strict as assert } from 'node:assert';
import { test } from 'node:test';

import {
  pickDefaultSizeFrom,
  pickDefaultVariant,
  isDefaultVariantInStock,
} from './default-variant.ts';

/** Shapes a product the way /api/products/slug/:slug returns it. */
const product = (sizes) => ({
  name: 'Test Whisky',
  status: 'approved',
  // The API returns availability as an OBJECT, never a bare string.
  availability: { status: 'in_stock', stockLevel: 'high', availableFrom: 1 },
  priceRange: { min: 5000, max: 9000 },
  availableAt: sizes ? [{ sizes }] : [],
});

test('picks the first in-stock size, not the first size', () => {
  const sizes = [
    { size: '20cl', stock: 0, pricing: { websitePrice: 5000 } },
    { size: '70cl', stock: 12, pricing: { websitePrice: 9000 } },
  ];
  assert.equal(pickDefaultSizeFrom(sizes).size, '70cl');
  assert.equal(pickDefaultVariant(product(sizes)).price, 9000);
});

test('falls back to the first size when every size is sold out', () => {
  const sizes = [
    { size: '20cl', stock: 0, pricing: { websitePrice: 5000 } },
    { size: '70cl', stock: 0, pricing: { websitePrice: 9000 } },
  ];
  assert.equal(pickDefaultSizeFrom(sizes).size, '20cl');
});

// ── Standard-default rule (audit 2026-12-04: Jameson opened on 450cl) ────────

test('picks an explicit in-stock isDefault size ahead of any volume rule', () => {
  const sizes = [
    { size: '20cl', stock: 5, isDefault: true, pricing: { websitePrice: 8200 } },
    { size: '70cl', stock: 12, pricing: { websitePrice: 26000 } },
    { size: '450cl', stock: 3, pricing: { websitePrice: 172000 } },
  ];
  assert.equal(pickDefaultSizeFrom(sizes).size, '20cl');
});

test('without a flag, picks the size closest to the median volume (the standard bottle)', () => {
  // 20cl ₦8,200 / 70cl ₦26,000 / 450cl ₦172,000 — the bug opened on 450cl
  // because it was listed first; the median-volume rule lands on 70cl.
  const sizes = [
    { size: '450cl', stock: 3, volumeMl: 4500, pricing: { websitePrice: 172000 } },
    { size: '20cl', stock: 40, volumeMl: 200, pricing: { websitePrice: 8200 } },
    { size: '70cl', stock: 12, volumeMl: 700, pricing: { websitePrice: 26000 } },
  ];
  assert.equal(pickDefaultSizeFrom(sizes).size, '70cl');
});

test('with two sizes, the tie on the median goes to the lower volume (mid/lowest, never max)', () => {
  const sizes = [
    { size: '1L', stock: 7, volumeMl: 1000, pricing: { websitePrice: 40000 } },
    { size: '20cl', stock: 9, volumeMl: 200, pricing: { websitePrice: 9000 } },
  ];
  assert.equal(pickDefaultSizeFrom(sizes).size, '20cl');
});

test('a sold-out isDefault flag is ignored in favour of an in-stock size', () => {
  const sizes = [
    { size: '20cl', stock: 40, volumeMl: 200, isDefault: true, pricing: { websitePrice: 8200 } },
    { size: '70cl', stock: 0, volumeMl: 700, isDefault: true, pricing: { websitePrice: 26000 } },
  ];
  assert.equal(pickDefaultSizeFrom(sizes).size, '20cl');
});

test('ignores an unavailable default and stale representative size with physical stock remaining', () => {
  const standard = { _id: 'standard', size: '70cl', stock: 12, pricing: { websitePrice: 26000 } };
  for (const unavailable of [{ availableStock: 0 }, { availability: 'out_of_stock' }, { inStock: false }, { minOrderQuantity: 6 }]) {
    const mini = { _id: 'mini', size: '20cl', stock: 3, isDefault: true, pricing: { websitePrice: 8200 }, ...unavailable };
    const sizes = [mini, standard];
    const p = { ...product(sizes), availableAt: [{ _id: 'seller', sizes }], shoppingOffer: { subProductId: 'seller', sizeId: 'mini' } };
    assert.equal(pickDefaultSizeFrom(sizes), standard);
    assert.equal(pickDefaultVariant(p).price, 26000);
    assert.equal(isDefaultVariantInStock({ ...p, availableAt: [{ _id: 'seller', sizes: [mini] }] }), false);
  }
});

test('parses the volume off the size label when no volumeMl is present', () => {
  const sizes = [
    { size: '450cl', stock: 3, pricing: { websitePrice: 172000 } },
    { size: '70cl', stock: 12, pricing: { websitePrice: 26000 } },
    { size: '20cl', stock: 40, pricing: { websitePrice: 8200 } },
  ];
  assert.equal(pickDefaultSizeFrom(sizes).size, '70cl');
});

test('a flagged default wins even when it is not listed first', () => {
  const sizes = [
    { size: '1.5L', stock: 4, volumeMl: 1500, pricing: { websitePrice: 60000 } },
    { size: '75cl', stock: 20, isDefault: true, pricing: { websitePrice: 25000 } },
    { size: '37.5cl', stock: 6, volumeMl: 375, pricing: { websitePrice: 14000 } },
  ];
  assert.equal(pickDefaultSizeFrom(sizes).size, '75cl');
});

test('an in-stock default variant reports in stock', () => {
  assert.equal(
    isDefaultVariantInStock(product([{ size: '70cl', stock: 12 }])),
    true,
  );
});

test('a fully sold-out product reports out of stock', () => {
  assert.equal(
    isDefaultVariantInStock(product([{ size: '70cl', stock: 0 }])),
    false,
  );
});

// The bug this module now guards against: `product:availability` and the
// JSON-LD Offer advertised "in stock" for every variant-less product, because
// the old rule compared the availability OBJECT to the string "out_of_stock"
// (always true) and read `status`, which holds "approved", not stock state.
// The Detail component renders "✗ Out of Stock" here — there is no size to
// select — so the markup has to agree.
test('regression: a product with no vendor sizes reports out of stock', () => {
  const p = product(null);
  assert.equal(pickDefaultVariant(p), null);
  assert.notEqual(p.availability, 'out_of_stock', 'availability is an object, not a string');
  assert.equal(isDefaultVariantInStock(p), false);
});

test('regression: a vendor entry with an empty size list reports out of stock', () => {
  assert.equal(isDefaultVariantInStock(product([])), false);
});
