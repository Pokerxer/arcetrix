/**
 * create-platform-seller-tenant.js
 *
 * Creates (or reports) the DrinksHarbour house seller: the tenant that owns
 * listings DrinksHarbour sells itself, such as the /occasions event services
 * (scripts/seed-occasion-service-products.js). User decision 3 Dec 2026.
 *
 * It sells through the marketplace like any tenant but is not a paying vendor:
 *   - Tenant.isPlatformSeller = true  → left out of /api/stores (vendors directory + sitemap)
 *   - NOT isSystemTenant              → that flag (on Wyn City) picks the tenant
 *                                       super-admin catalogue creation defaults to
 *   - status approved, plan enterprise, subscriptionStatus active, no
 *     billingProvider / Paystack codes → entitlements never lapse, billing
 *     notice + reconciliation jobs never pick it up
 *   - no users, no bank account       → no tenant emails; payouts fail closed
 *   - revenueModel markup, markupPercentage 0, platformMarkupPercentage 0
 *                                     → customer price = Size.costPrice = Size.sellingPrice
 *   - slug 'drinksharbour' is a reserved subdomain (platform middleware) → no subdomain shop
 *   - one marketplace warehouse (code DH-WH-001) set in warehouseSettings
 *   - contactEmail = PLATFORM_SELLER_EMAIL || ADMIN_EMAIL → the "new order"
 *     seller email (order.controller) reaches the DrinksHarbour team; a
 *     tenant with no contactEmail gets no order alert at all
 *
 *   node scripts/create-platform-seller-tenant.js           # dry run (default)
 *   APPLY=1 node scripts/create-platform-seller-tenant.js   # write
 */
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const mongoose = require('mongoose');
const Tenant = require('../models/Tenant');
const Warehouse = require('../models/Warehouse');

const SLUG = 'drinksharbour';
const ADDRESS = { street: '39 Gana Street', city: 'Maitama', state: 'FCT - Abuja', country: 'Nigeria' };

async function main() {
  const apply = process.env.APPLY === '1';
  await mongoose.connect(process.env.MONGODB_URI || process.env.MONGO_URI);
  console.log(`${apply ? 'APPLY' : 'DRY RUN'} — db ${mongoose.connection.db.databaseName}`);

  let tenant = await Tenant.findOne({ $or: [{ isPlatformSeller: true }, { slug: SLUG }] });
  if (tenant && !tenant.isPlatformSeller) throw new Error(`Slug ${SLUG} is taken by a non-house tenant ${tenant._id} — stop`);
  console.log(tenant ? `tenant exists ${tenant._id} (${tenant.name})` : `tenant NEW: DrinksHarbour (${SLUG})`);
  if (!apply) {
    if (tenant) console.log(`warehouses: ${JSON.stringify(tenant.warehouseSettings?.marketplaceWarehouses || [])} · contactEmail ${tenant.contactEmail ? 'set' : 'MISSING (apply sets it)'}`);
    await mongoose.disconnect();
    return;
  }

  if (!tenant) {
    tenant = await Tenant.create({
      name: 'DrinksHarbour', slug: SLUG, isPlatformSeller: true, isSystemTenant: false,
      status: 'approved', approvedAt: new Date(), plan: 'enterprise', subscriptionStatus: 'active',
      revenueModel: 'markup', markupPercentage: 0, commissionPercentage: 0, platformMarkupPercentage: 0,
      defaultCurrency: 'NGN', country: 'Nigeria', address: ADDRESS, enforceAgeVerification: false,
      notes: 'DrinksHarbour house seller (isPlatformSeller) — platform-owned listings such as /occasions event services. No users, billing or payouts. scripts/create-platform-seller-tenant.js',
    });
    console.log(`created tenant ${tenant._id}`);
  }

  const notifyEmail = process.env.PLATFORM_SELLER_EMAIL || process.env.ADMIN_EMAIL;
  if (!tenant.contactEmail && notifyEmail) {
    await Tenant.updateOne({ _id: tenant._id }, { $set: { contactEmail: notifyEmail } });
    console.log('contactEmail set from PLATFORM_SELLER_EMAIL/ADMIN_EMAIL (order alerts)');
  }

  let warehouse = await Warehouse.findOne({ tenant: tenant._id, code: 'DH-WH-001' });
  if (!warehouse) {
    warehouse = await Warehouse.create({ tenant: tenant._id, name: 'DrinksHarbour', code: 'DH-WH-001', type: 'store', isActive: true, isDefault: true,
      notes: 'House seller marketplace warehouse (event services standing availability).' });
    console.log(`created warehouse ${warehouse._id}`);
  }
  const ws = tenant.warehouseSettings || {};
  const ids = (ws.marketplaceWarehouses || []).map(String);
  if (!ids.includes(String(warehouse._id)) || String(ws.defaultWarehouse || '') !== String(warehouse._id)) {
    await Tenant.updateOne({ _id: tenant._id }, { $set: {
      'warehouseSettings.defaultWarehouse': warehouse._id,
      'warehouseSettings.marketplaceWarehouses': [...new Set([...ids, String(warehouse._id)])].map(id => new mongoose.Types.ObjectId(id)),
    } });
    console.log('marketplace warehouse set');
  }
  console.log(`\nSERVICE_TENANT_ID=${tenant._id}  warehouse ${warehouse._id}`);
  await mongoose.disconnect();
}

main().catch(err => { console.error(err); process.exit(1); });
