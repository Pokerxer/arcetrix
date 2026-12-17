'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { listingPrice, publicProduct, pagination, normalizeCart, paymentMatches } = require('../services/storefrontPricing');
const sp = { _id: 'sp', tenant: 'tenant', sku: 'SKU', baseSellingPrice: 5000, costPrice: 1,
  availableStock: 10, product: { _id: 'p', name: 'Wine', isAlcoholic: true, abv: 12,
    volumeMl: 750, images: [{ url: 'https://image', uploadedBy: 'private' }], internalNotes: 'private' } };
const retailPrice = (sp, size) => listingPrice(sp, size).price;
test('retail pricing uses tenant retail and active discounts without marketplace markup', () => {
  assert.equal(retailPrice(sp, { sellingPrice: 8000, discountType: 'percentage', discountValue: 10 }), 7200);
  assert.equal(retailPrice(sp, { sellingPrice: 8000, discountType: 'fixed', discountValue: 1000, discountEnd: '2020-01-01' }), 8000);
  assert.throws(() => retailPrice({ baseSellingPrice: 0 }), /price/);
});
test('public catalogue serializes only explicit customer fields and variant retail prices', () => {
  const result = publicProduct(sp, [{ _id: 'size', sellingPrice: 6000, availableStock: 3, costPrice: 10 }]);
  assert.equal(result.id, 'sp');
  assert.equal(result.variants[0].sellingPrice, 6000);
  assert.equal(result.alcoholic, true);
  assert.equal(result.ageVerificationRequired, true);
  assert.equal(result.images[0].url, 'https://image');
  assert.doesNotMatch(JSON.stringify(result), /costPrice|internalNotes|uploadedBy|tenantRevenue/);
});
test('pagination rejects operator objects and bounds page size', () => {
  assert.deepEqual(pagination({}), { page: 1, limit: 20, skip: 0 });
  assert.throws(() => pagination({ limit: '101' }), /limit/);
  assert.throws(() => pagination({ page: { $gt: 0 } }), /page/);
});
test('cart merges duplicate variants before limits and rejects supplied monetary fields', () => {
  const id = 'a'.repeat(24), size = 'b'.repeat(24);
  assert.equal(normalizeCart({ items: [{ subProductId: id, sizeId: size, quantity: 2 }, { subProductId: id, sizeId: size, quantity: 3 }] })[0].quantity, 5);
  assert.throws(() => normalizeCart({ items: [{ subProductId: id, quantity: 0 }] }), /quantity/);
  assert.throws(() => normalizeCart({ items: [{ subProductId: id, quantity: 1, price: 1 }] }), /Unsupported/);
  assert.throws(() => normalizeCart({ items: [{ subProductId: id, quantity: 1 }], total: 1 }), /Unsupported/);
});
test('payment settlement requires exact reference, NGN and kobo amount', () => {
  const checkout = { reference: 'ref', amountKobo: 10001 };
  assert.equal(paymentMatches(checkout, { reference: 'ref', currency: 'NGN', amount: 100.01, status: 'success' }), true);
  for (const change of [{ reference: 'other' }, { currency: 'USD' }, { amount: 100 }, { status: 'pending' }]) {
    assert.equal(paymentMatches(checkout, { reference: 'ref', currency: 'NGN', amount: 100.01, status: 'success', ...change }), false);
  }
});
test('unpriced or out-of-stock variants cannot make the catalogue appear purchasable', () => {
  const product = publicProduct(sp, [{ _id: 'size', sellingPrice: 6000, availableStock: 0 }]);
  assert.equal(product.availability, false);
  assert.equal(publicProduct(sp, [{ _id: 'size', sellingPrice: 0 }]).sellingPrice, null);
});
test('optional base selling units retain their retail price when size variants exist', () => {
  const product = publicProduct({ ...sp, sellWithoutSizeVariants: true }, [{ _id: 'size', sellingPrice: 8000, availableStock: 1 }]);
  assert.equal(product.baseSellingPrice, 5000);
  assert.equal(product.sellingPrice, 5000);
});
test('case variants of ObjectIds combine as the same cart line', () => {
  const lower = 'abcdef'.repeat(4);
  const rows = normalizeCart({ items: [{ subProductId: lower, quantity: 1 }, { subProductId: lower.toUpperCase(), quantity: 1 }] });
  assert.equal(rows.length, 1); assert.equal(rows[0].quantity, 2);
});
test('public catalogue returns cleaned watch specifications', () => {
  const watch = { ...sp, product: { _id: 'w', name: 'Diver 41', type: 'fashion_watch', isAlcoholic: false,
    specifications: { movement: 'Automatic', caseSize: '41 mm', internalNote: 'cost 10', fit: 'Slim' } } };
  const result = publicProduct(watch, [{ _id: 'size', sellingPrice: 900000, availableStock: 1 }]);
  assert.deepEqual(result.specifications, { movement: 'Automatic', caseSize: '41 mm' });
  assert.equal(result.ageVerificationRequired, false);
});

test('types without an override keep their industry specification keys', () => {
  const dress = { ...sp, product: { _id: 'd', name: 'Wrap dress', type: 'fashion_dress', isAlcoholic: false,
    specifications: { fit: 'Relaxed', movement: 'Automatic' } } };
  assert.deepEqual(publicProduct(dress, []).specifications, { fit: 'Relaxed' });
});

test('products without specifications return an empty object', () => {
  assert.deepEqual(publicProduct(sp, []).specifications, {});
});
test('variants carry their size, colour and option dimensions verbatim', () => {
  const [v] = publicProduct(sp, [{ _id: 'size', size: 'm', displayName: '40 mm', colorName: 'Rose gold', colorHexCode: '#B76E79',
    optionName: 'Mesh strap', sellingPrice: 6000, availableStock: 3 }]).variants;
  assert.deepEqual([v.size, v.displayName, v.colorName, v.colorHex, v.optionName], ['m', '40 mm', 'Rose gold', '#B76E79', 'Mesh strap']);
  const [bare] = publicProduct(sp, [{ _id: 'size', sellingPrice: 6000, availableStock: 3 }]).variants;
  assert.deepEqual([bare.colorName, bare.colorHex, bare.optionName], [null, null, null]);
});
test('variants carry their own photos without private media fields', () => {
  const [v] = publicProduct(sp, [{ _id: 'size', colorName: 'Gold', image: { url: 'https://a', uploadedBy: 'x' },
    images: [{ url: 'https://b', alt: 'Side' }], imageScope: 'color', sellingPrice: 6000, availableStock: 3 }]).variants;
  assert.deepEqual(v.images, [{ url: 'https://a', alt: '' }, { url: 'https://b', alt: 'Side' }]);
  assert.equal(v.imageScope, 'color');
  assert.deepEqual(publicProduct(sp, [{ _id: 's', sellingPrice: 1, availableStock: 1 }]).variants[0].images, []);
});
test('prices saved in another currency are never served or charged as naira', () => {
  const usd = { ...sp, currency: 'USD', baseSellingPrice: 1600 };
  assert.deepEqual(listingPrice(usd), { price: 1600, currency: 'USD' });
  assert.deepEqual(listingPrice(sp, { sellingPrice: 1600, currency: 'USD' }), { price: 1600, currency: 'USD' });
  // A size without its own currency inherits the listing's.
  assert.deepEqual(listingPrice(usd, { sellingPrice: 1600 }), { price: 1600, currency: 'USD' });
  assert.deepEqual(listingPrice(sp, { sellingPrice: 1600, currency: 'ngn' }), { price: 1600, currency: 'NGN' });
  assert.deepEqual(listingPrice({ baseSellingPrice: 5000 }), { price: 5000, currency: 'NGN' }); // legacy rows without currency are NGN
  assert.throws(() => listingPrice({ ...sp, currency: 'EUR' }), /priced in EUR/); // not chargeable by Paystack
  const offer = publicProduct({ ...usd, sellWithoutSizeVariants: true }, [{ _id: 's', sellingPrice: 1600, currency: 'USD', availableStock: 3 }]);
  // Multi-currency (2026-12-09): the catalogue now serves it as USD, never as NGN.
  assert.deepEqual([offer.currency, offer.sellingPrice, offer.variants[0].currency], ['USD', 1600, 'USD']);
});
