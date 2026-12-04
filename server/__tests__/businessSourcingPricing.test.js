'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { priceSourcing, checkAllocation, calculateSourcing } = require('../services/businessSourcingPricing');

const item = { quantity: 10, allowAlternatives: false };

test('a manually costed line needs no supplier and prices like an allocation', async () => {
  const { verifySources } = require('../services/businessSourcingValidation');
  const manualOffer = {
    manualCost: true, allocatedQuantity: 10, availableQuantity: 10,
    unitCost: 80, verifiedAt: new Date(),
  };
  // No database access — the manual offer is skipped by source verification.
  await verifySources(item, [manualOffer]);
  checkAllocation(item, { status: 'available', quotes: [manualOffer] });
  const pricing = calculateSourcing({ proposedUnitPrice: 100, quotes: [manualOffer] });
  assert.equal(pricing.allocatedQuantity, 10);
  assert.equal(pricing.landedCost, 800);
  assert.equal(pricing.grossRevenue, 1000);
  assert.equal(pricing.belowMinimum, false);
  assert.ok(pricing.grossMarginPercent > 0);
});

test('sourcing estimates use allocated quantities only and exclude discounts from cost', () => {
  const result = priceSourcing({
    proposedUnitPrice: 12.34,
    discountPercent: 5,
    packagingCost: 2.35,
    quotes: [
      { allocatedQuantity: 3, unitCost: 6.13, transportCost: 1.12 },
      { allocatedQuantity: 7, unitCost: 7.07, transportCost: 5 },
      { allocatedQuantity: 0, unitCost: 99, transportCost: 99 },
    ],
  });
  assert.equal(result.grossRevenue, 123.4);
  assert.equal(result.discount, 6.17);
  assert.equal(result.netRevenue, 117.23);
  assert.equal(result.landedCost, 76.35);
  assert.equal(result.grossProfit, 40.88);
  assert.equal(result.grossMarginPercent, 34.87);
  assert.equal(result.markupPercent, 53.54);
});

test('sourcing cannot allocate more than verified supplier quantities or request quantities', () => {
  assert.throws(() => checkAllocation(item, {
    status: 'partial', quotes: [{ allocatedQuantity: 4, availableQuantity: 3, verifiedAt: new Date() }],
  }), /available quantity/);
  assert.throws(() => checkAllocation(item, {
    status: 'available', quotes: [{ allocatedQuantity: 11, availableQuantity: 11, verifiedAt: new Date() }],
  }), /requested quantity/);
});

test('sourcing requires a verified allocation and customer permission for alternate suggestions', () => {
  assert.throws(() => checkAllocation(item, {
    status: 'partial', quotes: [{ allocatedQuantity: 4, availableQuantity: 5 }],
  }), /confirm availability/);
  assert.throws(() => checkAllocation(item, {
    status: 'partial', quotes: [{ allocatedQuantity: 4, availableQuantity: 5, verifiedAt: new Date(), alternativeName: 'Replacement' }],
  }), /alternatives/);
});

test('pricing below the target margin requires super-admin approval with an explanation', () => {
  const input = { proposedUnitPrice: 10, discountPercent: 10, minimumMarginPercent: 3,
    quotes: [{ allocatedQuantity: 1, unitCost: 9.05 }] };
  assert.throws(() => priceSourcing(input), /override/);
  assert.throws(() => priceSourcing({ ...input, overrideReason: 'A customer goodwill adjustment.' }), /override/);
  assert.equal(priceSourcing({ ...input, overrideReason: 'A customer goodwill adjustment.' }, true).grossProfit, -0.05);
});

test('allocated supplier inputs must include an explicit confirmed unit cost', () => {
  const { parseSourcingOffer } = require('../services/businessSourcingValidation');
  const supplierId = '507f1f77bcf86cd799439011';
  assert.throws(() => parseSourcingOffer({ supplierId, allocatedQuantity: 1 }), /unit cost/);
  assert.equal(parseSourcingOffer({ supplierId, allocatedQuantity: 1, unitCost: 0 }).unitCost, 0);
});

test('platform sourcing endpoints deny unauthenticated, customer and tenant contexts', async () => {
  const sourcing = require('../routes/businessSourcing.routes');
  const { protect } = require('../middleware/auth.middleware');
  for (const layer of sourcing.stack) {
    const [auth, platformGuard] = layer.route.stack.map(step => step.handle);
    assert.equal(auth, protect);
    const error = await new Promise(resolve => auth({ headers: {} }, {}, resolve));
    assert.equal(error.statusCode, 401);
    for (const user of [
      { role: 'customer' },
      { role: 'tenant_admin' },
      { role: 'admin', tenant: 'tenant' },
    ]) {
      assert.throws(() => platformGuard({ user }, {}, () => assert.fail('Unexpected tenant or customer access')),
        { statusCode: 403 });
    }
    let allowed = false;
    platformGuard({ user: { role: 'super_admin' } }, {}, () => { allowed = true; });
    assert.equal(allowed, true);
  }
});

test('sourcing update rejects a stale request revision before saving the sourcing row', async (t) => {
  const { commitSourcing } = require('../services/businessSourcingCommit');
  const BusinessRequest = require('../models/BusinessRequest');
  const record = { _id: 'request', organization: 'organization', status: 'quotation_being_prepared', revision: 3 };
  const session = {};
  t.mock.method(BusinessRequest.db, 'transaction', async fn => fn(session));
  const scopedUpdate = t.mock.method(BusinessRequest, 'updateOne', async (filter, update, options) => {
    assert.deepEqual(filter, {
      _id: 'request', organization: 'organization', status: 'quotation_being_prepared',
      revision: 3, acceptedQuote: null,
    });
    assert.deepEqual(update, { $inc: { revision: 1 } });
    assert.equal(options.session, session);
    return { modifiedCount: 0 };
  });
  const save = t.mock.fn();
  await assert.rejects(commitSourcing(record, { save }), { statusCode: 409 });
  assert.equal(scopedUpdate.mock.callCount(), 1);
  assert.equal(save.mock.callCount(), 0);
});

test('the sourcing row and request revision are written in the same session', async (t) => {
  const { commitSourcing } = require('../services/businessSourcingCommit');
  const BusinessRequest = require('../models/BusinessRequest');
  const record = { _id: 'request', organization: 'organization', status: 'sourcing_in_progress', revision: 6 };
  const session = {};
  t.mock.method(BusinessRequest.db, 'transaction', async fn => fn(session));
  t.mock.method(BusinessRequest, 'updateOne', async (filter, update, options) => {
    assert.equal(options.session, session);
    return { modifiedCount: 1 };
  });
  const line = { save: t.mock.fn(async options => assert.equal(options.session, session)) };
  await commitSourcing(record, line);
  assert.equal(line.save.mock.callCount(), 1);
});

test('preview exposes a below-margin price and the smallest unit price clearing the target', () => {
  const { calculateSourcing } = require('../services/businessSourcingPricing');
  const proposal = {
    proposedUnitPrice: 10, discountPercent: 10, minimumMarginPercent: 20,
    quotes: [{ allocatedQuantity: 3, unitCost: 9.02 }],
  };
  const preview = calculateSourcing(proposal);
  assert.equal(preview.belowMinimum, true);
  assert.equal(preview.minimumUnitPrice, 12.53);
  assert.throws(() => priceSourcing({ ...proposal, proposedUnitPrice: 12.52 }), /override/);
  assert.equal(priceSourcing({ ...proposal, proposedUnitPrice: preview.minimumUnitPrice }).belowMinimum, false);
  assert.equal(calculateSourcing({ ...proposal, discountPercent: 100 }).minimumUnitPrice, null);
  assert.equal(priceSourcing({
    proposedUnitPrice: 1, minimumMarginPercent: 29,
    quotes: [{ allocatedQuantity: 1, unitCost: 0.71 }],
  }).minimumUnitPrice, 1);
});

test('the preview route calculates without saving and rejects a draft based on a missing record', async (t) => {
  const router = require('../routes/businessSourcing.routes');
  const BusinessRequest = require('../models/BusinessRequest');
  const Sourcing = require('../models/businessSourcing');
  const Supplier = require('../models/businessSourcingSupplier');
  const [requestId, itemId, organization, userId, supplierId] = [1, 2, 3, 4, 5].map(id => String(id).padStart(24, '0'));
  t.mock.method(BusinessRequest, 'findById', () => ({
    select: () => ({ lean: async () => ({
      _id: requestId, organization, status: 'under_review', items: [{ _id: itemId, quantity: 2 }],
    }) }),
  }));
  t.mock.method(Supplier, 'find', () => ({
    select: () => ({ lean: async () => [{ _id: supplierId, status: 'verified' }] }),
  }));
  const BusinessAccount = require('../models/BusinessAccount');
  t.mock.method(BusinessAccount, 'findById', () => ({ select: () => ({ lean: async () => ({ status: 'approved' }) }) }));
  const find = t.mock.method(Sourcing, 'findOne', async () => null);
  const save = t.mock.method(Sourcing.prototype, 'save');
  const route = router.stack.find(layer => layer.route.path.endsWith('/:itemId/preview')).route;
  const handle = route.stack.at(-1).handle;
  const req = {
    params: { requestId, itemId },
    user: { _id: userId },
    body: {
      version: null, status: 'available', proposedUnitPrice: 8, minimumMarginPercent: 0,
      quotes: [{ supplierId, allocatedQuantity: 2, availableQuantity: 3, unitCost: 10, verifiedAt: '2026-01-01' }],
    },
  };
  const json = t.mock.fn();
  await handle(req, { json }, error => { throw error; });
  const { data } = json.mock.calls[0].arguments[0];
  assert.equal(data.allocatedQuantity, 2);
  assert.equal(data.belowMinimum, true);
  assert.equal(data.minimumUnitPrice, 10);
  assert.equal(save.mock.callCount(), 0);

  find.mock.mockImplementation(async () => ({ __v: 0 }));
  await assert.rejects(handle(req, { json }, error => { throw error; }), { statusCode: 409 });
  assert.equal(json.mock.callCount(), 1);
});

test('automatic sourcing optimizes across pack thresholds and excludes incompatible variants', () => {
  const { recommendMarketplaceSourcing } = require('../services/businessSourcingRecommendation');
  const offers = [
    { tenantId: 'a', subProductId: 'a', sizes: [{
      sizeId: 'a', displayName: '75cl', volumeMl: 750, unitsPerPack: 6,
      platformCostPrice: 11, finalPrice: 14, packThreshold: 6, packPlatformCostPrice: 5, packUnitPrice: 9,
      warehouses: [{ warehouseId: 'a', availableStock: 6 }],
    }] },
    { tenantId: 'b', subProductId: 'b', sizes: [{
      sizeId: 'b', displayName: '750 ml', volumeMl: 750, unitsPerPack: 6,
      platformCostPrice: 8, finalPrice: 11, warehouses: [{ warehouseId: 'b', availableStock: 12 }],
    }, {
      sizeId: 'wrong', displayName: '1 L', volumeMl: 1000, unitsPerPack: 6,
      platformCostPrice: 1, finalPrice: 2, warehouses: [{ warehouseId: 'wrong', availableStock: 100 }],
    }] },
  ];
  const bottles = recommendMarketplaceSourcing({ quantity: 8, unit: 'bottles', size: '750ml' }, offers);
  assert.deepEqual(bottles.quotes.map(q => [q.tenantId, q.allocatedQuantity, q.unitCost]), [['a', 6, 5], ['b', 2, 8]]);
  assert.equal(bottles.proposedUnitPrice, 9.5);
  const cartons = recommendMarketplaceSourcing({ quantity: 2, unit: 'carton', size: '75cl', packaging: '6 per carton' }, offers);
  assert.deepEqual(cartons.quotes.map(q => [q.tenantId, q.allocatedQuantity, q.unitCost]), [['a', 1, 30], ['b', 1, 48]]);
  assert.equal(recommendMarketplaceSourcing({ quantity: 2, unit: 'bottle' }, offers), null);
});

test('automatic rates require pack stock at one warehouse and use requested pack units', () => {
  const { marketplaceRates, rateAt } = require('../services/businessSourcingRecommendation');
  const size = {
    displayName: '330ml', unitsPerPack: 6, platformCostPrice: 10, finalPrice: 12,
    packThreshold: 6, packPlatformCostPrice: 7, packUnitPrice: 9,
  };
  const shortWarehouse = marketplaceRates({ unit: 'bottle' }, size, { availableStock: 5 });
  assert.equal(rateAt(shortWarehouse, 5).cost, 1000);
  const carton = marketplaceRates({ unit: 'carton', packaging: 'case-6' }, size, { availableStock: 11 });
  assert.equal(carton.stock, 1);
  assert.equal(rateAt(carton, 1).cost, 4200);
  assert.equal(marketplaceRates({ unit: 'carton', packaging: '12 per carton' }, size, { availableStock: 12 }), null);
  assert.equal(marketplaceRates({ unit: 'bottle' }, { ...size, minOrderQuantity: 6 }, { availableStock: 5 }), null);
});

test('vendor choices convert cases to physical units and apply quantity-based marketplace prices', () => {
  const { marketplaceLineOptions } = require('../services/businessSourcingRecommendation');
  const item = { quantity: 2, unit: 'case', size: '75cl', packaging: '6 per case' };
  const size = {
    sizeId: '750', displayName: '750 ml', unitsPerPack: 6, platformCostPrice: 100, finalPrice: 120,
    packThreshold: 6, packPlatformCostPrice: 80, packUnitPrice: 110,
    warehouses: [{ warehouseId: 'empty', availableStock: 5 }, { warehouseId: 'stocked', availableStock: 15 }],
  };
  const options = marketplaceLineOptions(item, [{ tenantId: 'vendor', tenantName: 'Vendor', subProductId: 'listing', sizes: [size] }]);
  assert.equal(options.length, 1);
  assert.equal(options[0].unitsPerRequested, 6);
  assert.equal(options[0].proposedUnitPrice, 660);
  assert.equal(options[0].allocatedQuantity, 2);
  assert.equal(options[0].quotes[0].unitCost, 480);
});

test('selling markup uses platform or manual cost and keeps quotation quantities in requested packs', () => {
  const { sourcingSellingPrice } = require('../services/businessSourcingPricing');
  assert.equal(sourcingSellingPrice({ sellingMarkupPercent: 15, manualUnitCost: 100, manualPackSize: 6, quotes: [] }), 690);
  assert.equal(sourcingSellingPrice({
    sellingMarkupPercent: 10, manualUnitCost: 1,
    quotes: [{ allocatedQuantity: 2, unitCost: 480, unitsPerRequested: 6 }],
  }), 528);
});

test('catalogue sourcing preserves linked requests and requires buyer consent for substitutions', () => {
  const { catalogueSourceMatch } = require('../services/businessSourcingRecommendation');
  const product = { _id: 'tonic', name: 'Tonic Water' };
  assert.deepEqual(catalogueSourceMatch({ name: ' tonic   water ' }, product), { alternativeName: '' });
  assert.deepEqual(catalogueSourceMatch({ product: 'tonic', name: 'Tonic' }, product), { alternativeName: '' });
  assert.equal(catalogueSourceMatch({ product: 'different', name: product.name }, product), null);
  assert.deepEqual(catalogueSourceMatch({ name: 'Soda', allowAlternatives: true }, product), { alternativeName: product.name });
});

test('legacy catalogue requests for an explicitly canned size list all matching vendors', () => {
  const { marketplaceLineOptions } = require('../services/businessSourcingRecommendation');
  const item = { product: 'tonic', size: 'Can 200ml', unit: 'bottle', quantity: 3 };
  const size = {
    sizeId: 'can', sizeName: 'can-200ml', displayName: 'Can 200ml', packagingType: 'can',
    unitsPerPack: 6, platformCostPrice: 200, finalPrice: 250,
    warehouses: [{ warehouseId: 'warehouse', availableStock: 10 }],
  };
  const options = marketplaceLineOptions(item, [
    { tenantId: 'first', tenantName: 'First Drinks', subProductId: 'first-listing', sizes: [size] },
    { tenantId: 'second', tenantName: 'Second Drinks', subProductId: 'second-listing', sizes: [{ ...size, platformCostPrice: 220 }] },
    { tenantId: 'bottle', tenantName: 'Bottle Vendor', subProductId: 'bottle-listing',
      sizes: [{ ...size, sizeName: 'bottle-200ml', displayName: 'Bottle 200ml', packagingType: undefined }] },
  ]);
  assert.deepEqual(options.map(option => [option.tenantName, option.quotes[0].unitCost]), [
    ['First Drinks', 200], ['Second Drinks', 220],
  ]);
  assert.equal(marketplaceLineOptions({ ...item, size: '200ml', packaging: 'bottle' }, [
    { tenantId: 'first', subProductId: 'first-listing', sizes: [size] },
  ]).length, 0);
});

test('a 70cl bottle request can use a vendor listing packaged as a six-pack', () => {
  const { marketplaceLineOptions } = require('../services/businessSourcingRecommendation');
  const item = { quantity: 12, unit: 'bottle', size: '70cl' };
  const size = {
    sizeId: '70cl', displayName: '70cl', sizeName: '70cl', packagingType: 'pack-6', unitsPerPack: 6,
    minOrderQuantity: 6, platformCostPrice: 38675.65, finalPrice: 42000,
    packThreshold: 6, packPlatformCostPrice: 38000, packUnitPrice: 41000,
    warehouses: [{ warehouseId: 'available', availableStock: 12 }, { warehouseId: 'short', availableStock: 5 }],
  };
  const offers = [{ tenantId: 'wyncity', tenantName: 'Wyn City', subProductId: 'jameson', sizes: [size] }];
  const options = marketplaceLineOptions(item, offers);
  assert.equal(options.length, 1);
  assert.equal(options[0].allocatedQuantity, 12);
  assert.equal(options[0].unitsPerRequested, 1);
  assert.equal(options[0].quotes[0].packSize, 6);
  assert.equal(options[0].quotes[0].unitCost, 38000);
  assert.equal(options[0].proposedUnitPrice, 41000);
  assert.equal(marketplaceLineOptions({ ...item, size: '1L' }, offers).length, 0);

  const canned = { ...size, sizeName: 'can-700ml', displayName: 'Can 700ml' };
  assert.equal(marketplaceLineOptions(item, [{ ...offers[0], sizes: [canned] }]).length, 0);
});

test('explicit catalogue selection offers a different size only when alternatives are allowed', () => {
  const { marketplaceLineOptions } = require('../services/businessSourcingRecommendation');
  const item = { name: 'Original Whisky', product: 'original', quantity: 12, unit: 'bottle', size: '70cl', allowAlternatives: true };
  const size = {
    sizeId: 'larger', sizeName: '1L', displayName: '1L', packagingType: 'pack-6', unitsPerPack: 6,
    platformCostPrice: 100, finalPrice: 120, warehouses: [{ warehouseId: 'warehouse', availableStock: 12 }],
  };
  const offers = [{ tenantName: 'Vendor', tenantId: 'vendor', subProductId: 'listing', sizes: [size] }];
  const replacement = { _id: 'replacement', name: 'Replacement Whisky' };
  const now = new Date();
  assert.equal(marketplaceLineOptions(item, offers).length, 0);
  const [option] = marketplaceLineOptions(item, offers, now, replacement);
  assert.deepEqual(
    [option.quotes[0].productId, option.quotes[0].alternativeName, option.quotes[0].alternativeSizeName, option.quotes[0].allocatedQuantity],
    ['replacement', 'Replacement Whisky', '1L', 12],
  );
  const [differentSize] = marketplaceLineOptions(item, offers, now, { _id: 'original', name: item.name });
  assert.equal(differentSize.quotes[0].alternativeName, item.name);
  assert.equal(differentSize.quotes[0].alternativeSizeName, '1L');
  assert.equal(marketplaceLineOptions({ ...item, allowAlternatives: false }, offers, now, replacement).length, 0);
});

test('an edited sourcing pack converts warehouse units and preserves the vendor pricing threshold', () => {
  const { marketplaceLineOptions } = require('../services/businessSourcingRecommendation');
  const item = { quantity: 2, unit: 'case', size: '750 ml', packaging: '6 per case', sourcingPackSize: 4 };
  const size = {
    sizeId: '750', displayName: '750 ml', unitsPerPack: 6, platformCostPrice: 100, finalPrice: 120,
    packThreshold: 6, packPlatformCostPrice: 80, packUnitPrice: 110,
    warehouses: [{ warehouseId: 'warehouse', availableStock: 9 }],
  };
  const offers = [{ tenantId: 'vendor', tenantName: 'Vendor', subProductId: 'listing', sizes: [size] }];
  const [option] = marketplaceLineOptions(item, offers);
  assert.equal(option.allocatedQuantity, 2);
  assert.equal(option.quotes[0].availableQuantity, 2);
  assert.equal(option.quotes[0].packSize, 4);
  assert.equal(option.quotes[0].unitsPerRequested, 4);
  assert.equal(option.quotes[0].unitCost, 320);
  assert.equal(marketplaceLineOptions({ ...item, quantity: 1 }, offers)[0].quotes[0].unitCost, 400);
  assert.equal(marketplaceLineOptions({ ...item, size: '1L' }, offers).length, 0);
});

test('an unrecognised requested unit falls back to single units so vendors stay selectable', () => {
  const { recommendMarketplaceSourcing, marketplaceLineOptions } = require('../services/businessSourcingRecommendation');
  // Intake noise (OCR prices, free-text) can leave a line's unit outside the
  // pack and single vocabularies. The line must still match single-unit offers.
  const offers = [{
    tenantId: 'vendor', tenantName: 'Vendor', subProductId: 'listing',
    sizes: [{
      sizeId: 'size', displayName: '70cl', unitsPerPack: 6, platformCostPrice: 100, finalPrice: 120,
      warehouses: [{ warehouseId: 'warehouse', availableStock: 3 }],
    }],
  }];
  const recommendation = recommendMarketplaceSourcing({ quantity: 1, unit: '16000' }, offers);
  assert.ok(recommendation);
  assert.equal(recommendation.allocatedQuantity, 1);
  assert.equal(recommendation.quotes[0].unitsPerRequested, 1);
  const options = marketplaceLineOptions({ quantity: 1, unit: '16000', allowAlternatives: true }, offers, new Date(), { _id: 'p', name: 'Any Drink' });
  assert.equal(options.length, 1);
});

test('a sourcing draft may hold a quoted name and markup before any cost exists', async (t) => {
  const router = require('../routes/businessSourcing.routes');
  const BusinessRequest = require('../models/BusinessRequest');
  const Sourcing = require('../models/businessSourcing');
  const BusinessAccount = require('../models/BusinessAccount');
  const [requestId, itemId, organization, userId] = [1, 2, 3, 4].map(id => String(id).padStart(24, '0'));
  t.mock.method(BusinessRequest, 'findById', () => ({
    select: () => ({ lean: async () => ({
      _id: requestId, organization, status: 'under_review', items: [{ _id: itemId, name: 'Monin syrup', quantity: 2, unit: 'bottle' }],
    }) }),
  }));
  t.mock.method(BusinessAccount, 'findById', () => ({ select: () => ({ lean: async () => ({ status: 'walk_in' }) }) }));
  t.mock.method(Sourcing, 'findOne', async () => null);
  const route = router.stack.find(layer => layer.route.path.endsWith('/:itemId/preview')).route;
  const handle = route.stack.at(-1).handle;
  const body = { version: null, proposedUnitPrice: 0, quotes: [], sellingMarkupPercent: 20, quotedName: 'Monin Caramel Syrup 70cl' };
  const json = t.mock.fn();

  await handle({ params: { requestId, itemId }, user: { _id: userId }, body: { ...body, status: 'sourcing' } }, { json }, error => { throw error; });
  assert.equal(json.mock.callCount(), 1, 'the draft is accepted');

  await assert.rejects(
    handle({ params: { requestId, itemId }, user: { _id: userId }, body: { ...body, status: 'available' } }, { json }, error => { throw error; }),
    /Allocate the full requested quantity|manual cost/,
  );
});
