'use strict';
// Interstate delivery pricing — audit item 2.
// Covers the weight/dimension derivation, the per-state zone formula, the two
// first-class option types (doorstep vs park pickup) and the same-state
// fulfilment preference used by the public estimate endpoint.
const test = require('node:test');
const assert = require('node:assert/strict');

const {
  quoteInterstate,
  zoneForState,
  MAX_FEE,
} = require('../data/interstate-rates');
const { unitWeightGrams, cartWeightKg } = require('../services/delivery/parcelWeight');
const { estimateDelivery } = require('../services/delivery/estimate.service');

const SubProduct = require('../models/SubProduct');
const Size = require('../models/Size');
const Tenant = require('../models/Tenant');

// ── Zone lookup ──────────────────────────────────────────────────────────────
test('states map to delivery zones with a remote catch-all', () => {
  assert.equal(zoneForState('FCT - Abuja').id, 'fct');
  assert.equal(zoneForState('Abuja').id, 'fct');
  assert.equal(zoneForState('Lagos').id, 'southwest');
  assert.equal(zoneForState('Kano').id, 'far_north');
  assert.equal(zoneForState('Atlantis').id, 'remote');
});

// ── Weight derivation from size variants ─────────────────────────────────────
test('explicit shipping weight wins, then volume with tare, then size-code parsing', () => {
  assert.equal(unitWeightGrams({ size: '70cl', shippingWeight: 2000 }), 2000);
  assert.equal(unitWeightGrams({ size: '70cl', volumeMl: 700 }), 1280); // 700 liquid + 580 glass
  assert.equal(unitWeightGrams({ size: '20cl', volumeMl: 200 }), 550);
  assert.equal(unitWeightGrams({ size: '450cl', volumeMl: 4500 }), 7700);
  assert.equal(unitWeightGrams({ size: '70cl' }), 1280); // code fallback when no measurements
  assert.equal(unitWeightGrams({ size: '500g', weightGrams: 500 }), 500 + 60); // dry goods + packaging
  assert.equal(unitWeightGrams({ size: 'pack-6', unitsPerPack: 6, volumeMl: 330 }), (330 + 420) * 6);
});

test('cart weight is the sum of line quantities', () => {
  const weight = cartWeightKg([
    { quantity: 2, size: { size: '70cl', volumeMl: 700 } },
    { quantity: 1, size: { size: '20cl', volumeMl: 200 } },
  ]);
  assert.equal(weight.grams, 1280 * 2 + 550);
});

// ── The audited example: 2× 70cl cart (~2.56kg) ──────────────────────────────
test('two-bottle 70cl cart: Lagos is priced from weight, not a flat ₦20,000', () => {
  const weightKg = cartWeightKg([{ quantity: 2, size: { size: '70cl', volumeMl: 700 } }]).weightKg;
  const lagos = quoteInterstate({ originState: 'FCT - Abuja', destinationState: 'Lagos', weightKg });
  assert.equal(zoneForState('Lagos').id, 'southwest');
  // 6,000 base (first 2kg) + 1 chargeable kg × 1,000 — far below the old flat fee.
  assert.equal(lagos.doorstep.fee, 7000);
  assert.deepEqual([lagos.doorstep.daysMin, lagos.doorstep.daysMax], [3, 5]);
  assert.equal(lagos.doorstep.eta, '3–5 days');
  // Park pickup is materially cheaper for the same cart.
  assert.equal(lagos.pickup.fee, 2500);
  assert.ok(lagos.pickup.fee < lagos.doorstep.fee);
  assert.ok(lagos.pickup.daysMax <= lagos.doorstep.daysMax);
  assert.deepEqual(lagos.pickup.points, []);
});

test('same Abuja cart stays local-priced (₦2,500–3,000), matching today’s fee', () => {
  const weightKg = cartWeightKg([{ quantity: 2, size: { size: '70cl', volumeMl: 700 } }]).weightKg;
  const abuja = quoteInterstate({
    originState: 'FCT - Abuja',
    destinationState: 'FCT - Abuja',
    destinationLga: 'Abuja Municipal',
    weightKg,
  });
  assert.equal(abuja.doorstep.intra, true);
  // intra base 2,500 + 1 chargeable kg × 500
  assert.equal(abuja.doorstep.fee, 3000);
  assert.ok(abuja.pickup.fee <= abuja.doorstep.fee);
});

test('same-state deliveries from any origin use intra-state rates', () => {
  const lagosLocal = quoteInterstate({ originState: 'Lagos', destinationState: 'Lagos', weightKg: 1.3 });
  assert.equal(lagosLocal.doorstep.intra, true);
  assert.equal(lagosLocal.doorstep.fee, 2500); // ceil(1.3)=2kg → within included weight
  const kadunaLocal = quoteInterstate({ originState: 'Kaduna', destinationState: 'Kaduna', weightKg: 3.5 });
  assert.equal(kadunaLocal.doorstep.intra, true);
  assert.equal(kadunaLocal.doorstep.fee, 3500); // 2,500 base + 2 chargeable kg (ceil 3.5→4) × 500
  // Cross-state stays interstate even between zones.
  const crossState = quoteInterstate({ originState: 'Lagos', destinationState: 'FCT - Abuja', weightKg: 1.3 });
  assert.equal(crossState.doorstep.intra, false);
});

test('LGA deltas adjust fee and ETA, and huge parcels clamp at the ceiling', () => {
  const base = quoteInterstate({ originState: 'FCT - Abuja', destinationState: 'Lagos', weightKg: 2.6 });
  const epe = quoteInterstate({
    originState: 'FCT - Abuja', destinationState: 'Lagos', destinationLga: 'Epe', weightKg: 2.6,
  });
  assert.equal(epe.doorstep.fee, base.doorstep.fee + 1500);
  assert.equal(epe.doorstep.daysMax, base.doorstep.daysMax + 1);

  const heavy = quoteInterstate({ originState: 'FCT - Abuja', destinationState: 'Kano', weightKg: 120 });
  assert.equal(heavy.doorstep.fee, MAX_FEE);
  assert.ok(heavy.pickup.fee <= heavy.doorstep.fee);
});

// ── Estimate service (Mongo models mocked) ───────────────────────────────────
const chain = rows => ({ select: () => ({ lean: () => Promise.resolve(rows) }) });
const projectedChain = rows => ({
  select: fields => ({
    lean: async () => rows.map(row => Object.fromEntries(
      Object.entries(row).filter(([key]) => fields.split(' ').includes(key)),
    )),
  }),
});

test('the checkout quote prices the actual stock-validated cart', async t => {
  const { estimateDeliveryOptions, estimateValidations } = require('../controllers/deliveryEstimate.controller');
  const { validate } = require('../middleware/validation.middleware');
  const item = { subProductId: '507f1f77bcf86cd799439011', sizeId: '507f1f77bcf86cd799439012', quantity: 2 };
  const req = { query: { checkout: 'true' }, body: { items: [item], destination: { state: 'Lagos', lga: 'Ikeja' } } };
  t.mock.method(require('../services/cart.service'), 'validateCartItems', async (items, options) => {
    assert.equal(options.checkout, true);
    assert.deepEqual(items, [item]);
    return [{ currentPrice: 26_000, status: 'price_changed' }];
  });
  t.mock.method(SubProduct, 'find', () => chain([{ _id: item.subProductId, tenant: 't1' }]));
  t.mock.method(Size, 'find', () => chain([{ _id: item.sizeId, tenant: 't1', subproduct: item.subProductId, size: '70cl' }]));
  t.mock.method(Tenant, 'find', () => chain([{ _id: 't1', normalizedState: 'FCT - Abuja' }]));

  const next = error => { if (error) throw error; };
  await validate(estimateValidations)(req, {}, next);
  let body;
  await estimateDeliveryOptions(req, { json: response => { body = response; } }, next);
  assert.equal(body.data.source, 'parcel');
  assert.equal(body.data.baseFee, 7000);
  assert.equal(body.data.fee, 7000);
  assert.deepEqual([body.data.deliveryDaysMin, body.data.deliveryDaysMax], [3, 5]);
});

test('checkout and preview price saved dimensions and quantities by chargeable weight', async t => {
  const { getParcelCheckoutRate } = require('../services/delivery/checkoutParcel.service');
  const item = { subProductId: 'sp1', sizeId: 's1', quantity: 2 };
  const listing = { _id: 'sp1', product: 'p1', tenant: 't1', availableStock: 10 };
  const variants = [{
    _id: 's1', tenant: 't1', subproduct: 'sp1', size: 'pack-6',
    shippingWeight: 2000, dimensions: { length: 30, width: 25, height: 20 },
    unitsPerPack: 6, sellingPrice: 26_000, status: 'active', availableStock: 10,
  }];
  t.mock.method(SubProduct, 'find', () => projectedChain([listing]));
  t.mock.method(Size, 'find', () => projectedChain(variants));
  t.mock.method(Tenant, 'find', () => projectedChain([{ _id: 't1', normalizedState: 'FCT - Abuja' }]));

  const checkout = { items: [item], state: 'Lagos', subtotal: 52_000 };
  const previewRequest = { items: [item], destination: { state: 'Lagos' } };
  // Each packed selling unit is 3 kg by volume and 2 kg on the scale.
  assert.equal((await getParcelCheckoutRate(checkout)).fee, 10_000);
  const preview = await estimateDelivery(previewRequest);
  assert.equal(preview.options.find(option => option.type === 'doorstep').fee, 10_000);
  assert.equal(preview.weightKg, 4);
  assert.equal(preview.options.find(option => option.type === 'pickup').checkoutAvailable, false);

  variants[0].dimensions.height = 0;
  assert.equal((await getParcelCheckoutRate(checkout)).fee, 8_000);
  variants[0].dimensions.height = 10;
  assert.equal((await getParcelCheckoutRate(checkout)).fee, 8_000);
});

test('checkout parcel fees use the selected seller, selected sizes and server subtotal', async t => {
  const { getParcelCheckoutRate, verifyParcelCheckoutRate } = require('../services/delivery/checkoutParcel.service');
  const t1 = { _id: 't1', normalizedState: 'FCT - Abuja' };
  const sp1 = { _id: 'sp1', tenant: 't1' };
  const sizes = [
    { _id: 's1', subproduct: 'sp1', tenant: 't1', size: '20cl' },
    { _id: 's2', subproduct: 'sp1', tenant: 't1', size: '70cl' },
  ];
  t.mock.method(SubProduct, 'find', () => chain([sp1]));
  t.mock.method(Size, 'find', () => chain(sizes));
  t.mock.method(Tenant, 'find', () => chain([t1]));
  const order = {
    items: [{ subProductId: 'sp1', sizeId: 's1', quantity: 1 }, { subProductId: 'sp1', sizeId: 's2', quantity: 2 }],
    state: 'Lagos', lga: 'Epe', subtotal: 100_000,
  };
  const rate = await getParcelCheckoutRate(order);
  assert.equal(rate.fee, 9500);
  assert.deepEqual([rate.deliveryDaysMin, rate.deliveryDaysMax], [4, 6]);
  assert.deepEqual(await verifyParcelCheckoutRate({ ...order, quotedBaseFee: 9500 }), rate);
  await assert.rejects(verifyParcelCheckoutRate({ ...order, quotedBaseFee: 2500 }), /Delivery fee could not be verified/);
  assert.equal((await getParcelCheckoutRate({ ...order, subtotal: 10_000_000 })).fee, 0);
  await assert.rejects(getParcelCheckoutRate({ ...order, items: [{ subProductId: 'sp1', sizeId: 'other', quantity: 1 }] }), /variant/);
});

test('a preview for a selected size uses the owner even when another seller is nearer', async t => {
  const own = { _id: 'sp1', tenant: 't1', product: 'p1', availableStock: 10 };
  const nearby = { _id: 'sp2', tenant: 't2', product: 'p1', availableStock: 10 };
  const size = { _id: 's1', subproduct: 'sp1', tenant: 't1', size: '70cl', sellingPrice: 26_000 };
  t.mock.method(SubProduct, 'find', () => chain([own, nearby]));
  t.mock.method(Size, 'find', () => chain([size]));
  t.mock.method(Tenant, 'find', () => chain([
    { _id: 't1', normalizedState: 'FCT - Abuja' }, { _id: 't2', normalizedState: 'Lagos' },
  ]));
  const preview = await estimateDelivery({ items: [{ subProductId: 'sp1', sizeId: 's1', quantity: 2 }], destination: { state: 'Lagos' } });
  assert.equal(preview.options.find(option => option.type === 'doorstep').fee, 7000);
  assert.equal(preview.sameStateFulfilled, false);
});

test('estimate prefers a same-state fulfilling tenant for the same product', async t => {
  const fctTenant = { _id: 't1', name: 'Abuja Wine Cellar', slug: 'abuja-wine-cellar', normalizedState: 'FCT - Abuja', status: 'approved' };
  const lagosTenant = { _id: 't2', name: 'Lagos Drinks Hub', slug: 'lagos-drinks-hub', normalizedState: 'Lagos', status: 'approved' };
  const cartSp = { _id: 'sp1', product: 'p1', tenant: 't1', availableStock: 10, sizes: ['70cl'] };
  const lagosSp = { _id: 'sp2', product: 'p1', tenant: 't2', availableStock: 5, sizes: ['70cl'] };
  const size = { _id: 's1', subproduct: 'sp2', tenant: 't2', size: '70cl', volumeMl: 700, sellingPrice: 80000, isDefault: true, availableStock: 5 };

  t.mock.method(SubProduct, 'find', q => chain([cartSp, lagosSp]));
  t.mock.method(Size, 'find', () => chain([size]));
  t.mock.method(Tenant, 'find', () => chain([fctTenant, lagosTenant]));

  const data = await estimateDelivery({
    items: [{ subProductId: 'sp1', quantity: 2 }],
    destination: { state: 'Lagos', lga: 'Ikeja' },
  });

  assert.equal(data.sameStateFulfilled, true);
  assert.equal(data.fulfilledBy.length, 1);
  assert.equal(data.fulfilledBy[0].slug, 'lagos-drinks-hub');
  assert.equal(data.fulfilledBy[0].state, 'Lagos');
  const doorstep = data.options.find(o => o.type === 'doorstep');
  const pickup = data.options.find(o => o.type === 'pickup');
  // Intra-state Lagos rates for the 2.56kg cart (2,500 base + 1 chargeable kg × 500).
  assert.equal(doorstep.fee, 3000);
  assert.equal(pickup.fee, 1000);
  assert.equal(doorstep.currency, 'NGN');
  // No costPrice or internal vendor data may ever leak.
  assert.ok(!JSON.stringify(data).includes('costPrice'));
});

test('estimate falls back to the owning tenant with interstate rates', async t => {
  const fctTenant = { _id: 't1', name: 'Abuja Wine Cellar', slug: 'abuja-wine-cellar', normalizedState: 'FCT - Abuja', status: 'approved' };
  const cartSp = { _id: 'sp1', product: 'p1', tenant: 't1', availableStock: 10, sizes: ['70cl'] };
  const size = { _id: 's1', subproduct: 'sp1', tenant: 't1', size: '70cl', volumeMl: 700, sellingPrice: 80000, isDefault: true, availableStock: 10 };

  t.mock.method(SubProduct, 'find', () => chain([cartSp]));
  t.mock.method(Size, 'find', () => chain([size]));
  t.mock.method(Tenant, 'find', () => chain([fctTenant]));

  const data = await estimateDelivery({
    items: [{ subProductId: 'sp1', quantity: 2 }],
    destination: { state: 'Lagos' },
  });
  const doorstep = data.options.find(o => o.type === 'doorstep');
  assert.equal(data.sameStateFulfilled, false);
  assert.equal(data.fulfilledBy[0].slug, 'abuja-wine-cellar');
  assert.equal(doorstep.fee, 7000); // southwest base + 1 chargeable kg
  assert.equal(data.options.find(o => o.type === 'pickup').fee, 2500);
});

test('an unselected offer skips nearby sellers without enough stock on one active variant', async t => {
  const original = { _id: 'sp1', product: 'p1', tenant: 't1', availableStock: 8 };
  const nearby = { _id: 'sp2', product: 'p1', tenant: 't2', availableStock: 10 };
  const variants = [
    { _id: 's1', subproduct: 'sp1', tenant: 't1', size: '70cl', status: 'active', availableStock: 8 },
    { _id: 's2', subproduct: 'sp2', tenant: 't2', size: '20cl', status: 'inactive', isDefault: true, availableStock: 8 },
    { _id: 's3', subproduct: 'sp2', tenant: 't2', size: '70cl', status: 'active', availableStock: 2 },
  ];
  t.mock.method(SubProduct, 'find', query => chain(query._id ? [original] : [original, nearby]));
  t.mock.method(Size, 'find', () => chain(variants));
  t.mock.method(Tenant, 'find', () => chain([
    { _id: 't1', slug: 'abuja', normalizedState: 'FCT - Abuja' },
    { _id: 't2', slug: 'lagos', normalizedState: 'Lagos' },
  ]));

  const request = { items: [{ subProductId: 'sp1', quantity: 3 }], destination: { state: 'lagos state' } };
  const interstate = await estimateDelivery(request);
  assert.equal(interstate.fulfilledBy[0].slug, 'abuja');

  variants[2].availableStock = 3;
  const local = await estimateDelivery(request);
  assert.equal(local.fulfilledBy[0].slug, 'lagos');
  assert.equal(local.options.find(option => option.type === 'doorstep').fee, 3500);
});

test('estimate is free at the free-delivery threshold and rejects unavailable items', async t => {
  const fctTenant = { _id: 't1', name: 'Abuja Wine Cellar', slug: 'abuja-wine-cellar', normalizedState: 'FCT - Abuja', status: 'approved' };
  const cartSp = { _id: 'sp1', product: 'p1', tenant: 't1', availableStock: 10, sizes: ['70cl'] };
  const size = { _id: 's1', subproduct: 'sp1', tenant: 't1', size: '70cl', volumeMl: 700, sellingPrice: 20_000_000, isDefault: true, availableStock: 10 };

  t.mock.method(SubProduct, 'find', () => chain([cartSp]));
  t.mock.method(Size, 'find', () => chain([size]));
  t.mock.method(Tenant, 'find', () => chain([fctTenant]));

  const free = await estimateDelivery({
    items: [{ subProductId: 'sp1', quantity: 1 }],
    destination: { state: 'Lagos' },
  });
  assert.equal(free.options.every(o => o.fee === 0), true);
  assert.equal(free.isFree, true);
  assert.equal(free.options.find(option => option.type === 'doorstep').eta, '3–5 days');

  await assert.rejects(
    estimateDelivery({ items: [{ subProductId: 'spX', quantity: 1 }], destination: { state: 'Lagos' } }),
    /not available/,
  );
});
