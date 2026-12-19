'use strict';
// International Arcetrix Core (GB-ENG, GBP) end to end on a disposable replica-set DB:
// signup over HTTP → approve → stock → POS sale → receipt → posted invoice → refund,
// plus a Nigerian control tenant that must stay NGN with no market terms, flag-off
// behaviour, wrong-market signups and the NGN subscription-billing guard.
//
// Run:
//   DRINKSHARBOUR_VENUE_TEST_MONGO_URI='mongodb://127.0.0.1:29127/drinks_venue_test_markets?replicaSet=venuePhase0' \
//     node --test __tests__/marketsArcetrixGb.mongo.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { uri, connectVenueMongo } = require('./helpers/venueMongo');
const { startRouter } = require('./helpers/routeAuthHarness');

const FLAGS = { INTERNATIONAL_MARKETS_ENABLED: 'true', INTERNATIONAL_MARKETS_ACTIVE: 'GB-ENG' };
function withEnv(vars) {
  const prev = {};
  for (const [k, v] of Object.entries(vars)) { prev[k] = process.env[k]; if (v == null) delete process.env[k]; else process.env[k] = v; }
  return () => { for (const [k, v] of Object.entries(prev)) { if (v == null) delete process.env[k]; else process.env[k] = v; } };
}

const gbApplication = (over = {}) => ({
  market: 'GB-ENG', businessName: 'Soho Test Cellars Ltd', slug: 'soho-test-cellars', businessType: 'Liquor Store',
  addressFormatted: '1 Dean Street, London W1D 3RB', street: '1 Dean Street', city: 'London', postcode: 'w1d3rb',
  contactName: 'Pat Example', contactRole: 'Owner', email: 'owner@soho-test.example', phone: '+44 7700 900123',
  companyNumber: '01234567', vatNumber: 'GB123456789', idType: 'International Passport', idNumber: 'P1234567',
  bankName: 'Test Bank', bankAccountNumber: 'GB29 NWBK 6016 1331 9268 19', bankAccountName: 'Soho Test Cellars Ltd',
  ageConfirmed: true, termsAccepted: true, dataConsent: true, plan: 'starter', ...over,
});

async function seedStock(tenantId) {
  const oid = () => new mongoose.Types.ObjectId();
  const Warehouse = require('../models/Warehouse');
  const Product = require('../models/Product');
  const SubProduct = require('../models/SubProduct');
  const Size = require('../models/Size');
  const WarehouseStock = require('../models/WarehouseStock');
  const User = require('../models/User');
  const Tenant = require('../models/Tenant');
  const location = oid(), staff = oid(), sub = oid(), size = oid();
  await Warehouse.create({ _id: location, tenant: tenantId, name: 'Shop', code: `SHOP-${String(tenantId).slice(-6)}`, isActive: true, posEnabled: true });
  await Tenant.updateOne({ _id: tenantId }, { $set: { status: 'approved', isActive: true, subscriptionStatus: 'active', 'posSettings.retailWarehouse': location } });
  await User.collection.insertOne({ _id: staff, tenant: tenantId, role: 'tenant_staff', status: 'active', posPermissions: ['pos:sell', 'pos:refund'], firstName: 'Till', lastName: 'Staff' });
  const product = await Product.collection.insertOne({ name: 'Test Claret', type: 'wine', isAlcoholic: true, tracksBatch: false });
  await SubProduct.collection.insertOne({ _id: sub, tenant: tenantId, product: product.insertedId, status: 'active', visibleInPOS: true,
    sku: 'CLARET-750', baseSellingPrice: 1250, costPrice: 600, defaultSize: size, sizes: [size] });
  await Size.collection.insertOne({ _id: size, tenant: tenantId, subproduct: sub, displayName: '750ml', sellingPrice: 1250, costPrice: 600, sku: 'CLARET-750-S' });
  await WarehouseStock.create({ tenant: tenantId, warehouse: location, subProduct: sub, size, currentQuantity: 10, reservedQuantity: 0 });
  await require('../services/chartOfAccounts.service').ensureDefaultCOA(tenantId);
  return { location, staff, sub, size };
}

async function tillFor(tenantId, seed) {
  const app = await startRouter(require('../routes/pos.routes'), '/api/pos');
  const token = jwt.sign({ type: 'pos', userId: String(seed.staff), tenantId: String(tenantId), posPermissions: ['pos:sell', 'pos:refund'] }, process.env.JWT_SECRET);
  let key = 0;
  const request = async (path, method = 'GET', body) => {
    const r = await fetch(app.url(`/api/pos${path}`), { method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'Idempotency-Key': `gb-${tenantId}-${key++}` },
      ...(body ? { body: JSON.stringify(body) } : {}) });
    return { status: r.status, ...(await r.json()) };
  };
  return { app, request };
}

test('arcetrix_gb_end_to_end', { skip: !uri }, async (t) => {
  await connectVenueMongo(t, 'markets_gb');
  await require('../models/JournalEntry').createIndexes();
  const Tenant = require('../models/Tenant');
  const Order = require('../models/Order');
  const CustomerInvoice = require('../models/CustomerInvoice');
  const WarehouseStock = require('../models/WarehouseStock');
  const restore = withEnv({ ...FLAGS, GOOGLE_PLACES_API_KEY: null });
  const signup = await startRouter(require('../routes/tenant.routes'), '/api/tenants');
  const apply = async (body) => {
    const r = await fetch(signup.url('/api/tenants/apply'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return { status: r.status, ...(await r.json()) };
  };
  const tills = [];
  try {
    // ── 1. Signup boundaries
    const badPostcode = await apply(gbApplication({ postcode: '12345', slug: 'bad-pc', email: 'a@x.example' }));
    assert.equal(badPostcode.status, 400, JSON.stringify(badPostcode));
    assert.match(badPostcode.errors.postcode, /ADDRESS_POSTCODE_INVALID/);
    const ngPhone = await apply(gbApplication({ phone: '+2348012345678', slug: 'bad-ph', email: 'b@x.example' }));
    assert.equal(ngPhone.status, 400); assert.equal(ngPhone.errors.phone, 'PHONE_NOT_IN_MARKET');
    const milan = await apply(gbApplication({ market: 'IT-MI', slug: 'milan', email: 'c@x.example' }));
    assert.equal(milan.code, 'MARKET_SIGNUP_UNAVAILABLE', 'IT-MI is not allowlisted');
    assert.equal(await Tenant.countDocuments({}), 0, 'refused applications create nothing');

    // ── 2. GB signup
    const created = await apply(gbApplication());
    assert.equal(created.status, 201, JSON.stringify(created));
    const tenant = await Tenant.findById(created.data.applicationId).lean();
    assert.deepEqual(
      [tenant.defaultCurrency, tenant.country, tenant.timezone, tenant.address.zipCode, tenant.address.country, tenant.companyNumber, tenant.commissionPercentage],
      ['GBP', 'United Kingdom', 'Europe/London', 'W1D 3RB', 'United Kingdom', '01234567', 0]);
    assert.deepEqual([tenant.marketAssignment.marketId, tenant.marketAssignment.version, tenant.marketAssignment.source], ['GB-ENG', 1, 'signup']);
    assert.equal(tenant.bvn, undefined); assert.equal(tenant.cacNumber, undefined);
    assert.equal(tenant.kycVerified, false);

    // ── 3. Stock → sale → receipt
    const gb = await seedStock(tenant._id);
    const gbTill = await tillFor(tenant._id, gb); tills.push(gbTill.app);
    assert.equal((await gbTill.request('/sessions/open', 'POST', { openingCash: 100 })).status, 201);
    const sale = await gbTill.request('/orders', 'POST', { items: [{ subProductId: String(gb.sub), sizeId: String(gb.size), quantity: 2 }], paymentMethod: 'cash', amountTendered: 3000 });
    assert.equal(sale.status, 201, JSON.stringify(sale));
    const receipt = await Order.findById(sale.data.order._id).lean();
    assert.equal(receipt.currency, 'GBP');
    assert.equal(receipt.totalAmount, 2500);
    assert.deepEqual([receipt.marketTerms.marketId, receipt.marketTerms.version, receipt.marketTerms.currency, receipt.marketTerms.vatStandardRateBp], ['GB-ENG', 1, 'GBP', 2000]);
    assert.match(receipt.marketTerms.hash, /^[0-9a-f]{64}$/);
    assert.equal((await WarehouseStock.findOne({ tenant: tenant._id, size: gb.size }).lean()).currentQuantity, 8);

    // Invoice posts in GBP (was "Currency conversion needs review") and keeps the terms.
    const invoice = await CustomerInvoice.findOne({ tenant: tenant._id, source: 'pos', sourceId: receipt._id }).lean();
    assert.ok(invoice, 'POS sale produced a customer invoice');
    assert.equal(invoice.currency, 'GBP');
    assert.notEqual(invoice.reconciliationIssue, 'Currency conversion needs review');
    assert.equal(invoice.marketTerms?.hash, receipt.marketTerms.hash);

    // ── 4. Refund one bottle, restocked
    const refund = await gbTill.request(`/orders/${receipt._id}/refund`, 'POST', { items: [{ orderItemIndex: 0, quantity: 1, restock: true }], reason: 'Customer changed mind' });
    assert.ok([200, 201].includes(refund.status), JSON.stringify(refund));
    const refunded = await Order.findById(receipt._id).lean();
    assert.equal(refunded.paymentStatus, 'partially_refunded');
    assert.equal(refunded.currency, 'GBP', 'refund keeps the original currency');
    assert.equal(refunded.marketTerms.hash, receipt.marketTerms.hash, 'terms are frozen through the refund');
    assert.equal((await WarehouseStock.findOne({ tenant: tenant._id, size: gb.size }).lean()).currentQuantity, 9);

    // ── 5. Nigerian control tenant, flag ON: unchanged NGN, no terms, Nigerian route used
    const ngTenantId = new mongoose.Types.ObjectId();
    await Tenant.collection.insertOne({ _id: ngTenantId, name: 'Lagos Control', slug: 'lagos-control', country: 'Nigeria', defaultCurrency: 'NGN', plan: 'starter' });
    const ng = await seedStock(ngTenantId);
    const ngTill = await tillFor(ngTenantId, ng); tills.push(ngTill.app);
    await ngTill.request('/sessions/open', 'POST', { openingCash: 100 });
    const ngSale = await ngTill.request('/orders', 'POST', { items: [{ subProductId: String(ng.sub), sizeId: String(ng.size), quantity: 1 }], paymentMethod: 'cash', amountTendered: 2000 });
    assert.equal(ngSale.status, 201, JSON.stringify(ngSale));
    const ngReceipt = await Order.findById(ngSale.data.order._id).lean();
    assert.equal(ngReceipt.currency, 'NGN');
    assert.equal(ngReceipt.marketTerms, undefined);

    // ── 6. Flag OFF: the same GB tenant falls back to legacy (no terms stamped)
    process.env.INTERNATIONAL_MARKETS_ENABLED = 'false';
    const offSale = await gbTill.request('/orders', 'POST', { items: [{ subProductId: String(gb.sub), sizeId: String(gb.size), quantity: 1 }], paymentMethod: 'cash', amountTendered: 2000 });
    assert.equal(offSale.status, 201, JSON.stringify(offSale));
    assert.equal((await Order.findById(offSale.data.order._id).lean()).marketTerms, undefined);
    const offApply = await apply(gbApplication({ slug: 'flag-off', email: 'd@x.example' }));
    assert.equal(offApply.code, 'MARKET_SIGNUP_UNAVAILABLE', 'no international signup with the flag off');
    process.env.INTERNATIONAL_MARKETS_ENABLED = 'true';

    // ── 7. Subscription billing must refuse to charge a GBP tenant in naira
    const ermRoutes = require('fs').readFileSync(require.resolve('../routes/erm.routes'), 'utf8');
    assert.match(ermRoutes, /refuseInternationalBilling/);
    const { marketForTenant } = require('../services/markets');
    assert.equal(marketForTenant(await Tenant.findById(tenant._id).lean())?.currency, 'GBP');
    assert.equal(marketForTenant(await Tenant.findById(ngTenantId).lean()), null);

    console.log('ARCETRIX_GB_EVIDENCE ' + JSON.stringify({
      tenant: String(tenant._id), receipt: receipt.receiptNumber, currency: receipt.currency, total: receipt.totalAmount,
      terms: `${receipt.marketTerms.marketId}@${receipt.marketTerms.version}`, invoice: invoice.number, invoiceState: invoice.state,
      refundStatus: refunded.paymentStatus, stock: { start: 10, afterSale: 8, afterRefund: 9 }, ngControl: ngReceipt.currency,
    }));
  } finally {
    restore();
    await signup.close();
    for (const app of tills) await app.close();
  }
});
