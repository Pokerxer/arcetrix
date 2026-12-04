/**
 * seed-occasion-service-products.js
 *
 * Creates (or re-pins) the four event services the /occasions planner buys
 * through the storefront cart (client lib/occasionServiceProducts.ts — the
 * slugs must match). One unit = one of what the planner counts:
 *
 *   event-ice-bag                     5kg ice bag            ₦2,300
 *   event-chest-cooler-hire           6ft × 3ft cooler hire  ₦50,000
 *   event-server                      one server per event   ₦20,000
 *   event-cocktail-service-per-guest  cocktails, per guest   ₦5,000
 * (the planner's SERVICE_RATES, client lib/wizardExtras.ts)
 *
 * Each = Product (type 'other', approved + published, so its product page
 * loads) + SubProduct on the owning tenant + one 'unit' Size. Customer price
 * is pinned like seed-gift-packaging.js (markup tenants: cost inverted, size
 * platformMarkupOverridePct 0). Idempotent: matches by slug, re-pins price.
 *
 * Owner: DrinksHarbour sells these itself (user decision 3 Dec 2026), so the
 * default owner is the house seller (Tenant.isPlatformSeller, created by
 * scripts/create-platform-seller-tenant.js; markup 0% → cost = price). Any
 * OTHER tenant's listing of these products (Wyn City held them first) is
 * retired: archived, unpublished, and its marketplace stock set to 0.
 *
 *   node scripts/seed-occasion-service-products.js            # dry run
 *   APPLY=1 node scripts/seed-occasion-service-products.js    # write
 *   SERVICE_TENANT_ID=<id> …                                  # owner (default: the isPlatformSeller tenant)
 */
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const mongoose = require('mongoose');
const Product = require('../models/Product');
const SubProduct = require('../models/SubProduct');
const Size = require('../models/Size');
const Tenant = require('../models/Tenant');
const User = require('../models/User');
const WarehouseStock = require('../models/WarehouseStock');
const { adjustStock } = require('../services/warehouse.service');

// Services are not physical stock, but the storefront sells only what the
// tenant's marketplace warehouse holds (services/marketplaceWarehouseStock.js),
// so each service gets a standing ledger balance there via adjustStock
// (WarehouseMovement + unified ledger rows, no unit cost).
const STOCK = 9999;
const SERVICES = [
  // SubProduct sku is GLOBALLY unique live (stale index) — Wyn City's retired
  // listings keep the unprefixed EVT-* skus, so the house seller uses DH-EVT-*.
  { slug: 'event-ice-bag', name: 'Event ice bag (5kg)', sku: 'DH-EVT-ICE-5KG', price: 2300, unit: 'Per 5kg bag',
    description: 'A 5kg bag of ice cubes delivered for your event — drinks served over ice and kept cold.' },
  { slug: 'event-chest-cooler-hire', name: 'Chest cooler hire (6ft × 3ft)', sku: 'DH-EVT-COOLER', price: 50000, unit: 'Per cooler, per event',
    description: 'A 6ft × 3ft chest cooler delivered and kept stocked so your drinks stay cold all event.' },
  { slug: 'event-server', name: 'Event server', sku: 'DH-EVT-SERVER', price: 20000, unit: 'Per server, per event',
    description: 'A trained server to pour and serve drinks at your event.' },
  { slug: 'event-cocktail-service-per-guest', name: 'Cocktail & mocktail service (per guest)', sku: 'DH-EVT-COCKTAIL', price: 5000, unit: 'Per guest',
    description: 'Mixed cocktails and alcohol-free mocktails, made and served at your event. Priced per guest served.' },
];

// Another tenant's copy of a service listing: off the storefront, stock 0
// (adjustStock 'adjusted' to 0 in every warehouse row it has), history kept.
async function retireListing(sub) {
  await SubProduct.updateOne({ _id: sub._id }, { $set: { status: 'archived', isPublished: false, visibleInOnlineStore: false, availableStock: 0, totalStock: 0 } });
  await Size.updateMany({ subproduct: sub._id }, { $set: { stock: 0, availableStock: 0 } });
  const rows = await WarehouseStock.find({ tenant: sub.tenant, subProduct: sub._id, currentQuantity: { $gt: 0 } }).lean();
  const actor = await User.findOne({ tenant: sub.tenant, role: 'tenant_admin' }).select('_id').lean();
  for (const row of rows) {
    await adjustStock({ warehouseId: row.warehouse, subProduct: sub._id, size: row.size, quantity: 0, type: 'adjusted',
      notes: 'Occasion service moved to the DrinksHarbour house seller (seed-occasion-service-products.js)' }, actor?._id ?? null, sub.tenant);
  }
  console.log(`  retired ${sub._id}: archived, unpublished, ${rows.length} stock row(s) set to 0`);
}

async function main() {
  const apply = process.env.APPLY === '1';
  await mongoose.connect(process.env.MONGODB_URI || process.env.MONGO_URI);
  const tenant = process.env.SERVICE_TENANT_ID
    ? await Tenant.findById(process.env.SERVICE_TENANT_ID).select('_id name status revenueModel markupPercentage warehouseSettings').lean()
    : await Tenant.findOne({ isPlatformSeller: true }).select('_id name status revenueModel markupPercentage warehouseSettings').lean();
  if (!tenant) throw new Error('Owning tenant not found — run scripts/create-platform-seller-tenant.js or set SERVICE_TENANT_ID');
  const revenueModel = tenant.revenueModel ?? 'markup';
  const markupPct = tenant.markupPercentage ?? 25;
  const settings = tenant.warehouseSettings || {};
  const warehouse = (settings.marketplaceWarehouses || [])[0] || settings.marketplaceWarehouse;
  if (!warehouse) throw new Error('Tenant has no marketplace warehouse selected');
  // The house seller has no users; the unified ledger (InventoryMovement)
  // requires performedBy, so fall back to a super_admin as the actor.
  const actor = await User.findOne({ tenant: tenant._id, role: 'tenant_admin' }).select('_id').lean()
    || await User.findOne({ role: 'super_admin' }).select('_id').lean();
  console.log(`marketplace warehouse ${warehouse} · actor ${actor?._id ?? '(none)'}`);
  console.log(`${apply ? 'APPLY' : 'DRY RUN'} — tenant ${tenant.name} (${tenant._id}, ${tenant.status}, ${revenueModel} ${markupPct}%)`);

  for (const svc of SERVICES) {
    const price = Math.ceil(svc.price / 100) * 100;
    const costPrice = revenueModel === 'markup' ? Math.round((price / (1 + markupPct / 100)) * 100) / 100 : 0;
    let product = await Product.findOne({ slug: svc.slug });
    console.log(`\n${svc.slug}: product ${product ? `exists ${product._id} (${product.status})` : 'NEW'} · ₦${price.toLocaleString()} · cost ${costPrice}`);
    const others = product ? await SubProduct.find({ product: product._id, tenant: { $ne: tenant._id } }).select('_id tenant status isPublished sizes').lean() : [];
    for (const o of others) console.log(`  retire other-tenant listing ${o._id} (tenant ${o.tenant}, ${o.status}${o.isPublished ? ', published' : ''})`);
    if (!apply) continue;
    for (const o of others) await retireListing(o);
    if (!product) {
      product = await Product.create({ name: svc.name, slug: svc.slug, type: 'other', isAlcoholic: false, description: svc.description,
        status: 'approved', isPublished: true, submissionSource: 'admin' });
    } else if (product.status !== 'approved' || !product.isPublished) {
      product.status = 'approved'; product.isPublished = true; await product.save();
    }
    let sub = await SubProduct.findOne({ product: product._id, tenant: tenant._id });
    const subFields = { baseSellingPrice: price, basePriceBeforePricelist: price, costPrice, status: 'active', isPublished: true,
      visibleInOnlineStore: true, availableStock: STOCK, totalStock: STOCK };
    if (!sub) sub = await SubProduct.create({ product: product._id, tenant: tenant._id, sku: svc.sku, description: svc.description, ...subFields });
    else { sub.set(subFields); await sub.save(); }
    const sizeFields = { subproduct: sub._id, tenant: tenant._id, size: 'unit', displayName: svc.unit, unitType: 'piece', sizeCategory: 'accessory',
      sellingPrice: price, costPrice, stock: STOCK, availableStock: STOCK, ...(revenueModel === 'markup' ? { platformMarkupOverridePct: 0 } : {}) };
    let size = await Size.findOne({ subproduct: sub._id });
    if (!size) {
      size = await Size.create(sizeFields);
      sub.sizes = [...(sub.sizes || []), size._id]; sub.defaultSize = size._id; await sub.save();
    } else { size.set(sizeFields); await size.save(); }
    const row = await WarehouseStock.findOne({ tenant: tenant._id, warehouse, subProduct: sub._id, size: size._id }).lean();
    if ((row?.currentQuantity || 0) < STOCK) {
      await adjustStock({ warehouseId: warehouse, subProduct: sub._id, size: size._id, quantity: STOCK, type: 'adjusted',
        notes: 'Occasion planner service — standing availability (seed-occasion-service-products.js)' }, actor?._id ?? null, tenant._id);
    }
    console.log(`  product ${product._id} · subproduct ${sub._id} · size ${size._id}`);
  }
  await mongoose.disconnect();
}

main().catch(err => { console.error(err); process.exit(1); });
