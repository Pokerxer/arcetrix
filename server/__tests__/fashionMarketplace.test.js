const test = require('node:test');
const assert = require('node:assert/strict');
const { eligible, publicOffer } = require('../services/fashionMarketplace');
const tenant = {
  _id: 'shop',
  status: 'approved',
  subscriptionStatus: 'active',
  businessType: 'Fashion Retail',
  slug: 'studio',
  name: 'Studio',
  revenueModel: 'commission',
  commissionPercentage: 12,
};
const product = {
  _id: 'dress',
  publicationScope: 'canonical',
  isPublished: true,
  status: 'approved',
  catalogKind: 'retail',
  type: 'fashion_dress',
  name: 'Dress',
  slug: 'dress',
};
const size = {
  _id: 'variant',
  size: 'M',
  subproduct: 'offer',
  tenant: 'shop',
  status: 'active',
  availability: 'available',
  availableStock: 3,
  stock: 3,
  costPrice: 200,
  sellingPrice: 10000,
  colorName: 'Ruby',
};
const row = { _id: 'offer', tenant, product, sizes: [size], isPublished: true, status: 'active' };
test('requires explicitly participating fashion boutique and canonical fashion product', () => {
  assert.ok(eligible(row, ['studio']));
  assert.ok(!eligible(row, []));
  for (const changes of [
    { businessType: 'General Retail' },
    { industries: ['home'] },
    { status: 'pending' },
    { subscriptionStatus: 'cancelled' },
  ])
    assert.ok(!eligible({ ...row, tenant: { ...tenant, ...changes } }, ['studio']));
  for (const changes of [
    { type: 'wine' },
    { type: 'fashion_unregistered' },
    { publicationScope: 'tenant_private' },
    { status: 'pending' },
    { isPublished: false },
  ])
    assert.ok(!eligible({ ...row, product: { ...product, ...changes } }, ['studio']));
  assert.ok(!eligible({ ...row, isPublished: false }, ['studio']));
});
test('only exposes public variant data from the same listing and tenant', () => {
  const offer = publicOffer({
    ...row,
    sizes: [size, { ...size, tenant: 'other' }, { ...size, subproduct: 'other' }],
  });
  assert.equal(offer.variants.length, 1);
  assert.equal(offer.variants[0].colour, 'Ruby');
  assert.ok(offer.variants[0].price > 0);
  assert.doesNotMatch(
    JSON.stringify(offer),
    /costPrice|commission|revenueModel|sellingPrice|warehouseSettings/,
  );
});
test('public fashion media uses the chosen store and excludes internal notes and file metadata', () => {
  const offer = publicOffer({
    ...row,
    tenant: { ...tenant, logo: { url: 'https://images.example/logo', publicId: 'private-id' } },
    imagesOverride: [{ url: 'https://images.example/listing', uploadedBy: 'private-owner' }],
    shortDescriptionOverride: 'Pure silk',
    tenantNotes: 'private note',
  });
  assert.equal(offer.logo, 'https://images.example/logo');
  assert.equal(offer.images[0], 'https://images.example/listing');
  assert.equal(offer.description, 'Pure silk');
  assert.doesNotMatch(JSON.stringify(offer), /private/);
});
test('kids categories retain garment slots and remain separate from adult models', () => {
  for (const name of ['Kids Dresses', 'Children’s clothing', 'Girls', 'Boys']) {
    const offer = publicOffer({ ...row, product: { ...product, category: { name } } });
    assert.equal(offer.department, 'Kids');
    assert.equal(offer.slot, 'dress');
  }
  assert.equal(publicOffer({ ...row, product: { ...product, category: { name: 'Men’s' } } }).department, 'Men');
});
