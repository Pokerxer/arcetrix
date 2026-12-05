const { test } = require('node:test');
const assert = require('node:assert/strict');

const { advertisedPriceForProduct, purchasableSize } = require('../utils/advertisedStorePrice');

// SearchProducts-style payload: sizes carry `_id`, `size`, `stock`,
// `availability`, `pricing.websitePrice`, `pricing.originalWebsitePrice`.
const size = (overrides = {}) => ({
  _id: 'size-id',
  size: '70cl',
  stock: 10,
  availability: 'in_stock',
  pricing: { websitePrice: 26000, originalWebsitePrice: 26000 },
  ...overrides,
});

test('advertises the lowest purchasable variant price beside its bottle', () => {
  const product = {
    availableAt: [
      { sizes: [size({ _id: 'a', size: '450cl', pricing: { websitePrice: 172000, originalWebsitePrice: 172000 } })] },
      { sizes: [size({ _id: 'b', size: '20cl', pricing: { websitePrice: 8200, originalWebsitePrice: 8200 } }), size({ _id: 'c', size: '70cl', pricing: { websitePrice: 26000, originalWebsitePrice: 26000 } })] },
    ],
  };
  const adv = advertisedPriceForProduct(product);
  assert.deepEqual(adv, {
    sizeId: 'b',
    sizeLabel: '20cl',
    isFrom: true,
    price: 8200,
    originalPrice: null,
  });
});

test('out-of-stock sizes are excluded from the advertised pool', () => {
  const product = {
    availableAt: [
      {
        sizes: [
          size({ _id: 'a', size: '20cl', stock: 0, pricing: { websitePrice: 8200, originalWebsitePrice: 8200 } }),
          size({ _id: 'b', size: '70cl', pricing: { websitePrice: 26000, originalWebsitePrice: 26000 } }),
        ],
      },
    ],
  };
  const adv = advertisedPriceForProduct(product);
  assert.equal(adv.sizeId, 'b');
  assert.equal(adv.sizeLabel, '70cl');
  // The remaining purchasable pool prices the same → no "From".
  assert.equal(adv.isFrom, false);
  assert.equal(adv.price, 26000);
});

test('falls back to listed sizes when nothing reports stock', () => {
  const product = {
    availableAt: [{ sizes: [size({ stock: 0 }), size({ _id: 'b', size: '45cl', stock: 0, pricing: { websitePrice: 15000, originalWebsitePrice: 15000 } })] }],
  };
  const adv = advertisedPriceForProduct(product);
  assert.equal(adv.sizeId, 'b');
  assert.equal(adv.isFrom, true);
  assert.equal(adv.price, 15000);
});

test('isFrom is false when every purchasable variant prices the same', () => {
  const product = {
    availableAt: [{ sizes: [size({ _id: 'a', size: '70cl' }), size({ _id: 'b', size: '75cl', pricing: { websitePrice: 26000, originalWebsitePrice: 26000 } })] }],
  };
  const adv = advertisedPriceForProduct(product);
  assert.equal(adv.isFrom, false);
  assert.equal(adv.price, 26000);
});

test('originalPrice only travels when it is a genuine pre-discount price', () => {
  const discounted = {
    availableAt: [{ sizes: [size({ _id: 'a', size: '70cl', pricing: { websitePrice: 20800, originalWebsitePrice: 26000 } })] }],
  };
  const adv = advertisedPriceForProduct(discounted);
  assert.equal(adv.originalPrice, 26000);

  const undiscounted = {
    availableAt: [{ sizes: [size({ _id: 'a', size: '70cl', pricing: { websitePrice: 26000, originalWebsitePrice: 26000 } })] }],
  };
  assert.equal(advertisedPriceForProduct(undiscounted).originalPrice, null);
});

test('returns null when the payload carries no usable price', () => {
  assert.equal(advertisedPriceForProduct(null), null);
  assert.equal(advertisedPriceForProduct({}), null);
  assert.equal(advertisedPriceForProduct({ availableAt: [{ sizes: [{ size: '70cl', pricing: { websitePrice: 0 } }] }] }), null);
  assert.equal(advertisedPriceForProduct({ availableAt: [{ sizes: [{ size: '70cl', pricing: {} }] }] }), null);
});

test('purchasableSize mirrors the client rule', () => {
  assert.equal(purchasableSize(size()), true);
  assert.equal(purchasableSize(size({ stock: 0 })), false);
  assert.equal(purchasableSize(size({ availability: 'out_of_stock' })), false);
  assert.equal(purchasableSize(size({ stock: undefined, availableStock: 3 })), true);
  assert.equal(purchasableSize(null), false);
});
