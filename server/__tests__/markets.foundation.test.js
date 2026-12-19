const test = require('node:test');
const assert = require('node:assert/strict');
const m = require('../services/markets');
const { createRegistry, validateMarket, snapshotTerms } = m;
const defs = require('../config/markets');

const now = new Date('2026-12-16T12:00:00Z');
const LIVE = { INTERNATIONAL_MARKETS_ENABLED: 'true', INTERNATIONAL_MARKETS_ACTIVE: 'GB-ENG,CH-ZH' };
// Test-only active copies (the real files stay draft).
const activate = (d) => ({ ...structuredClone(d), status: 'active', tax: { ...d.tax, verified: true }, alcohol: { ...d.alcohol, verified: true } });
const liveRegistry = createRegistry(defs.map((d) => (d.id === 'NG' || d.id === 'IT-MI' ? d : activate(d))));

const approved = (over = {}) => {
  const dims = {};
  for (const d of m.DIMENSIONS)
    dims[d] = { status: 'approved', evidence: [{ documentRef: `private:approvals/${d}.pdf` }], reviewedBy: 'u1', reviewedAt: '2026-12-01', expiresAt: '2027-06-01' };
  dims.alcoholCategories.scope = ['wine', 'beer', 'spirits'];
  return { dimensions: { ...dims, ...over } };
};
const store = (over = {}) => ({
  tenantId: 't1', locationId: 'L1', marketId: 'GB-ENG', country: 'GB',
  coverage: { postcodePrefixes: ['SW1'] }, approval: approved(),
  stock: { v1: 5 }, delivery: { etaMinutes: 60, fee: m.money(399, 'GBP') }, distanceKm: 2,
  ...over,
});
const dest = { country: 'GB', subdivision: 'GB-ENG', postcode: 'sw1a1aa' };

test('Nigeria is unchanged: NG trades with every flag off; pilots never do', () => {
  const r = m.registry;
  assert.equal(r.isLive(r.get('NG'), {}), true);
  for (const id of ['GB-ENG', 'IT-MI', 'CH-ZH']) {
    assert.equal(r.get(id).status, 'draft');
    assert.equal(r.isLive(r.get(id), LIVE), false, `${id} must stay off while draft`);
  }
  const ng = r.get('NG');
  assert.deepEqual([ng.currency, ng.timezone, ng.tax.vatStandardRateBp, ng.payments.checkoutOwner], ['NGN', 'Africa/Lagos', 750, 'platform']);
});

test('market files are validated: US must be per state, pilots cannot relax guards', () => {
  const gb = defs.find((d) => d.id === 'GB-ENG');
  assert.throws(() => validateMarket({ ...structuredClone(gb), id: 'US', country: 'US', subdivision: null }), /state by state/);
  assert.throws(() => validateMarket({ ...structuredClone(gb), delivery: { ...gb.delivery, crossBorderAlcohol: true } }), /cross-border/);
  assert.throws(() => validateMarket({ ...structuredClone(gb), payments: { ...gb.payments, platformHoldsFunds: true } }), /hold funds/);
  assert.throws(() => validateMarket({ ...structuredClone(gb), status: 'active' }), /unverified/);
  assert.throws(() => createRegistry([gb, gb]), /duplicate/);
});

test('a live market needs the flag, an active file AND the allowlist', () => {
  const gb = liveRegistry.get('GB-ENG');
  assert.equal(liveRegistry.isLive(gb, {}), false);
  assert.equal(liveRegistry.isLive(gb, { INTERNATIONAL_MARKETS_ENABLED: 'true' }), false);
  assert.equal(liveRegistry.isLive(gb, LIVE), true);
});

test('terms snapshot is stable and changes when terms change', () => {
  const a = snapshotTerms(m.registry.get('GB-ENG'));
  assert.equal(a.hash, snapshotTerms(m.registry.get('GB-ENG')).hash);
  assert.notEqual(a.hash, snapshotTerms(m.registry.get('IT-MI')).hash);
  assert.ok(Object.isFrozen(a));
});

test('money is exact and refuses mixed currencies', () => {
  assert.deepEqual({ ...m.fromDecimal('12.5', 'CHF') }, { amount: 1250, currency: 'CHF' });
  assert.throws(() => m.fromDecimal('1.005', 'EUR'), /decimal places/);
  assert.throws(() => m.add(m.money(1, 'GBP'), m.money(1, 'EUR')), /Cannot combine/);
  assert.throws(() => m.money(1.5, 'GBP'), /integer/);
  assert.equal(m.minorUnits('JPY'), 0);
});

test('market-specific VAT: inclusive pilots vs exclusive Nigeria', () => {
  const r = m.registry;
  assert.equal(m.taxFromGross(m.money(1200, 'GBP'), r.get('GB-ENG').tax.vatStandardRateBp).amount, 200);
  assert.equal(m.taxFromGross(m.money(12200, 'EUR'), r.get('IT-MI').tax.vatStandardRateBp).amount, 2200);
  assert.equal(m.taxFromGross(m.money(10810, 'CHF'), r.get('CH-ZH').tax.vatStandardRateBp).amount, 810);
  assert.equal(m.taxOnNet(m.money(10000, 'NGN'), r.get('NG').tax.vatStandardRateBp).amount, 750);
});

test('address/postcode boundaries per market', () => {
  const r = m.registry;
  const gb = m.validateAddress(r.get('GB-ENG'), { country: 'gb', street: '1 A St', city: 'London', postcode: 'sw1a1aa' });
  assert.equal(gb.ok, true); assert.equal(gb.normalized.postcode, 'SW1A 1AA');
  assert.equal(m.validateAddress(r.get('CH-ZH'), { country: 'CH', street: 'x', city: 'Zürich', postcode: '80011' }).ok, false);
  const it = m.validateAddress(r.get('IT-MI'), { country: 'CH', street: 'x', city: 'Milano', postcode: '20121', province: 'MI' });
  assert.deepEqual(it.errors.map((e) => e.code), ['ADDRESS_COUNTRY_MISMATCH']);
  assert.equal(m.validateAddress(r.get('NG'), { country: 'NG', street: 'x', city: 'Abuja', state: 'FCT' }).ok, true);
});

test('seller approval: missing, public evidence, expired licence and lapse pause new sales', () => {
  assert.equal(m.evaluateApproval({}, { now }).status, 'incomplete');
  assert.equal(m.evaluateApproval(approved(), { now }).canSell, true);
  const pub = approved({ licence: { ...approved().dimensions.licence, evidence: [{ documentRef: 'https://cdn/x.pdf' }] } });
  assert.deepEqual(m.evaluateApproval(pub, { now }).missing, ['licence']);
  const noExpiry = approved({ licence: { ...approved().dimensions.licence, expiresAt: undefined } });
  assert.deepEqual(m.evaluateApproval(noExpiry, { now }).missing, ['licence']);
  const lapsed = approved({ licence: { ...approved().dimensions.licence, expiresAt: '2026-12-15' } });
  const res = m.evaluateApproval(lapsed, { now });
  assert.equal(res.status, 'lapsed'); assert.equal(res.canDraftCatalogue, true);
  assert.throws(() => m.assertCanAcceptNewOrder(lapsed, { now }), (e) => e.code === 'SELLER_NOT_APPROVED');
  const soon = m.evaluateApproval(approved({ paymentReadiness: { ...approved().dimensions.paymentReadiness, expiresAt: '2026-12-20' } }), { now });
  assert.deepEqual(soon.expiringSoon.map((x) => x.dimension), ['paymentReadiness']);
});

test('eligibility filters hard rules first, then ranks by time, cost, distance', () => {
  const stores = [
    store({ locationId: 'far-fast', distanceKm: 9, delivery: { etaMinutes: 30, fee: m.money(500, 'GBP') } }),
    store({ locationId: 'near-slow', distanceKm: 1, delivery: { etaMinutes: 90, fee: m.money(100, 'GBP') } }),
    store({ locationId: 'cheap-tie', distanceKm: 5, delivery: { etaMinutes: 30, fee: m.money(300, 'GBP') } }),
    store({ locationId: 'no-stock', stock: { v1: 1 } }),
    store({ locationId: 'other-pc', coverage: { postcodes: ['E1 6AN'] } }),
    store({ locationId: 'swiss', marketId: 'CH-ZH', country: 'CH' }),
    store({ locationId: 'lapsed', approval: approved({ licence: { ...approved().dimensions.licence, expiresAt: '2026-01-01' } }) }),
    store({ locationId: 'eur-fee', delivery: { etaMinutes: 10, fee: m.money(1, 'EUR') } }),
  ];
  const { eligible, rejected } = m.eligibleStores({ destination: dest, stores, basket: [{ variantId: 'v1', qty: 2, category: 'wine' }], registry: liveRegistry, env: LIVE, now });
  assert.deepEqual(eligible.map((s) => s.locationId), ['cheap-tie', 'far-fast', 'near-slow']);
  const why = Object.fromEntries(rejected.map((r) => [r.locationId, r.reasons]));
  assert.deepEqual(why['no-stock'], ['OUT_OF_STOCK']);
  assert.deepEqual(why['other-pc'], ['POSTCODE_NOT_COVERED']);
  assert.ok(why.swiss.includes('CROSS_BORDER') && why.swiss.includes('STORE_OTHER_MARKET'));
  assert.deepEqual(why.lapsed, ['SELLER_NOT_APPROVED']);
  assert.deepEqual(why['eur-fee'], ['CURRENCY_MISMATCH']);
});

test('eligibility: unapproved category, draft market, flag off', () => {
  const s = store({ approval: { dimensions: { ...approved().dimensions, alcoholCategories: { ...approved().dimensions.alcoholCategories, scope: ['wine'] } } } });
  const r1 = m.eligibleStores({ destination: dest, stores: [s], basket: [{ variantId: 'v1', qty: 1, category: 'spirits' }], registry: liveRegistry, env: LIVE, now });
  assert.deepEqual(r1.rejected[0].reasons, ['CATEGORY_NOT_APPROVED']);
  const r2 = m.eligibleStores({ destination: dest, stores: [store()], basket: [{ variantId: 'v1', qty: 1 }], registry: liveRegistry, env: {}, now });
  assert.deepEqual(r2.rejected[0].reasons, ['MARKET_NOT_LIVE']);
  const r3 = m.eligibleStores({ destination: { country: 'IT', subdivision: 'IT-MI', postcode: '20121' }, stores: [store({ marketId: 'IT-MI', country: 'IT', coverage: { postcodes: ['20121'] }, delivery: { etaMinutes: 5, fee: m.money(0, 'EUR') } })], basket: [], registry: liveRegistry, env: { ...LIVE, INTERNATIONAL_MARKETS_ACTIVE: 'IT-MI' }, now });
  assert.deepEqual(r3.rejected[0].reasons, ['MARKET_NOT_LIVE'], 'IT-MI is still draft');
});

test('checkout recheck: stock gone or second retailer in basket is refused', () => {
  const args = { destination: dest, registry: liveRegistry, env: LIVE, now };
  assert.equal(m.recheckAtCheckout({ ...args, store: store(), basket: [{ variantId: 'v1', qty: 5 }] }).id, 'GB-ENG');
  assert.throws(() => m.recheckAtCheckout({ ...args, store: store(), basket: [{ variantId: 'v1', qty: 6 }] }),
    (e) => e.code === 'CHECKOUT_NOT_ELIGIBLE' && e.details.includes('OUT_OF_STOCK'));
  assert.throws(() => m.recheckAtCheckout({ ...args, store: store(), basket: [{ variantId: 'v1', qty: 1, tenantId: 't2', locationId: 'X' }] }),
    (e) => e.code === 'MULTI_RETAILER_BASKET');
});

test('handover: failed age check returns goods, retailer refunds, replay is a no-op', () => {
  const gb = m.registry.get('GB-ENG');
  let s = { state: 'out_for_delivery', history: [] };
  assert.throws(() => m.applyHandoverEvent(s, { eventId: 'e0', to: 'delivered', attended: false }, gb), (e) => e.code === 'UNATTENDED_HANDOVER_FORBIDDEN');
  assert.throws(() => m.applyHandoverEvent(s, { eventId: 'e0', to: 'delivered', attended: true }, gb), (e) => e.code === 'AGE_CHECK_REQUIRED');
  ({ shipment: s } = m.applyHandoverEvent(s, { eventId: 'e1', to: 'age_check_failed', by: 'rider' }, gb));
  assert.deepEqual(s.refund, { required: true, owner: 'retailer', reason: 'age_check_failed' });
  const replay = m.applyHandoverEvent(s, { eventId: 'e1', to: 'age_check_failed' }, gb);
  assert.equal(replay.changed, false); assert.equal(replay.shipment.history.length, 1);
  assert.throws(() => m.applyHandoverEvent(s, { eventId: 'e2', to: 'delivered', attended: true }, gb), /not allowed/);
  ({ shipment: s } = m.applyHandoverEvent(s, { eventId: 'e2', to: 'returning_to_store' }, gb));
  assert.throws(() => m.applyHandoverEvent(s, { eventId: 'e3', to: 'returned_to_store' }, gb), (e) => e.code === 'RETURN_DISPOSITION_REQUIRED');
  ({ shipment: s } = m.applyHandoverEvent(s, { eventId: 'e3', to: 'returned_to_store', disposition: 'restock' }, gb));
  assert.equal(s.history.length, 3);
  const ok = m.applyHandoverEvent({ state: 'out_for_delivery' }, { eventId: 'd', to: 'delivered', attended: true, ageCheck: { passed: true, method: 'photo_id', checkedBy: 'rider' } }, gb);
  assert.equal(ok.shipment.state, 'delivered');
});

test('recall: quarantines once (idempotent, own tenant only) and finds affected orders', async () => {
  const batches = [
    { _id: 'b1', tenant: 't1', warehouse: 'w', subProduct: 's', size: 'z', quantity: 4, quarantined: false, save: async function () {} },
    { _id: 'b2', tenant: 't2', warehouse: 'w', subProduct: 's', size: 'z', quantity: 9, quarantined: false, save: async function () {} },
  ];
  const incs = [];
  const WarehouseBatch = { find: async (q) => batches.filter((b) => b.tenant === q.tenant && q._id.$in.includes(b._id) && b.quarantined !== true) };
  const WarehouseStock = { updateOne: async (f, u) => incs.push(u.$inc.reservedQuantity) };
  const recall = { tenantId: 't1', batchIds: ['b1', 'b2'], reason: 'Supplier recall notice' };
  assert.equal((await m.quarantineRecalledBatches({ recall, now, WarehouseBatch, WarehouseStock })).quarantinedCount, 1);
  assert.equal((await m.quarantineRecalledBatches({ recall, now, WarehouseBatch, WarehouseStock })).quarantinedCount, 0);
  assert.deepEqual(incs, [4]); assert.equal(batches[1].quarantined, false);
  const orders = [
    { orderId: 'o1', tenantId: 't1', lines: [{ id: 'l1', batchAllocations: [{ batch: 'b1' }] }, { id: 'l2', batchAllocations: [{ batch: 'b9' }] }] },
    { orderId: 'o2', tenantId: 't2', lines: [{ id: 'l3', batchAllocations: [{ batch: 'b1' }] }] },
    { orderId: 'o3', tenantId: 't1', lines: [{ id: 'l4', batchAllocations: [] }] },
  ];
  assert.deepEqual(m.affectedOrders(orders, recall).map((o) => [o.orderId, o.lines.map((l) => l.id)]), [['o1', ['l1']]]);
  assert.throws(() => m.validateRecall({ tenantId: 't1', batchIds: ['b1'], reason: '' }), /reason/);
});

test('checkout disclosure names the legal seller and refund owner; no false compliance claims', () => {
  const gb = m.registry.get('GB-ENG');
  const retailer = { legalName: 'Soho Wines Ltd', registeredAddress: '1 Dean St, London', licenceRef: 'WCC/PL/123', refundContact: 'help@sohowines.example' };
  const d = m.checkoutDisclosure({ market: gb, retailer, total: m.money(2599, 'GBP'), delivery: { terms: 'Hand to adult 18+, ID checked' } });
  assert.equal(d.refunds.handledBy, 'Soho Wines Ltd');
  assert.equal(d.total.display, '£25.99');
  assert.equal(d.marketTermsVersion, 'GB-ENG@1');
  assert.throws(() => m.checkoutDisclosure({ market: gb, retailer, total: m.money(1, 'EUR'), delivery: { terms: 'x' } }), /GBP/);
  assert.throws(() => m.checkoutDisclosure({ market: gb, retailer: { ...retailer, licenceRef: '' }, total: m.money(1, 'GBP'), delivery: { terms: 'x' } }), /licenceRef/);
  for (const f of ['taxTreatment', 'fiscalReceipt', 'eInvoicing'])
    assert.throws(() => m.assertCompliantClaim(m.registry.get('IT-MI'), f), (e) => e.code === 'COMPLIANCE_UNVERIFIED');
});
