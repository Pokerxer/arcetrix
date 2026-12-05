import { test } from 'node:test';
import assert from 'node:assert/strict';
import { searchPrice } from './search-price.ts';

// Shape note (audit 2026-12-04): rows now carry the bottle the price belongs to
// so the search modal can render "From ₦8,200 · 20cl" and deep-link ?size=.

test('search shows the representative price and never treats a price range as a sale', () => {
  assert.deepEqual(searchPrice({ shoppingOffer: { price: 2500 }, priceRange: { min: 1000, max: 3000 } }), { price: 2500, original: undefined, sizeLabel: null, sizeId: null, isFrom: false });
  assert.deepEqual(searchPrice({ priceRange: { min: 1000, max: 3000 } }), { price: 1000, original: undefined, sizeLabel: null, sizeId: null, isFrom: false });
});

test('advertises the cheapest purchasable variant with its bottle size and ?size= id', () => {
  const product = {
    priceRange: { min: 8200, max: 172000 },
    availableAt: [{
      sizes: [
        { _id: 's450', size: '450cl', stock: 3, pricing: { websitePrice: 172000, currencySymbol: '₦' } },
        { _id: 's20', size: '20cl', stock: 40, pricing: { websitePrice: 8200, currencySymbol: '₦' } },
        { _id: 's70', size: '70cl', stock: 12, pricing: { websitePrice: 26000, currencySymbol: '₦' } },
      ],
    }],
  };
  assert.deepEqual(searchPrice(product), {
    price: 8200,
    original: undefined,
    sizeLabel: '20cl',
    sizeId: 's20',
    isFrom: true,
  });
});

test('a discounted cheapest size carries its pre-discount price for the strikethrough', () => {
  const product = {
    availableAt: [{
      sizes: [
        { _id: 's20', size: '20cl', stock: 40, pricing: { websitePrice: 8200, originalWebsitePrice: 9000, currencySymbol: '₦' } },
      ],
    }],
  };
  assert.deepEqual(searchPrice(product), {
    price: 8200,
    original: 9000,
    sizeLabel: '20cl',
    sizeId: 's20',
    isFrom: false,
  });
});

test('variants sharing one price carry no "From" — one honest bottle price', () => {
  const product = {
    availableAt: [{
      sizes: [
        { _id: 's35', size: '35cl', stock: 5, pricing: { websitePrice: 15000, currencySymbol: '₦' } },
        { _id: 's70', size: '70cl', stock: 12, pricing: { websitePrice: 15000, currencySymbol: '₦' } },
      ],
    }],
  };
  // No "From": every purchasable bottle costs the same, so the number and the
  // bottle describe each other without a range qualifier. The label follows
  // the representative/standard bottle, and the ?size= deep link stays bound
  // to that same row (pinned end-to-end by the search-robustness vitest row).
  assert.deepEqual(searchPrice(product), {
    price: 15000,
    original: undefined,
    sizeLabel: '35cl',
    sizeId: 's35',
    isFrom: false,
  });
  // A representative offer at the shared price keeps the label on that row.
  assert.deepEqual(searchPrice({ ...product, shoppingOffer: { sizeId: 's70' } }), {
    price: 15000,
    original: undefined,
    sizeLabel: '70cl',
    sizeId: 's70',
    isFrom: false,
  });
});
