#!/usr/bin/env node
'use strict';
// Seeds a DISPOSABLE local database for browser-checking the storefront market menu:
// two Nigerian retailers (no market assignment, like every tenant today) and one England
// retailer (marketAssignment GB-ENG, prices in GBP). Refuses anything but localhost and a
// database whose name starts with `dh_storefront_market_preview`. Re-running replaces the data.
//
//   node scripts/seed-storefront-market-preview.js \
//     --uri 'mongodb://127.0.0.1:27017/dh_storefront_market_preview?replicaSet=rs0'
//   node scripts/seed-storefront-market-preview.js --uri ... --drop   # delete the database
const mongoose = require('mongoose');

function argValue(name) {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : undefined;
}

function assertDisposable(uri) {
  const m = /^mongodb:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/(dh_storefront_market_preview\w*)(\?|$)/.exec(uri || '');
  if (!m) throw new Error('Refusing: --uri must be mongodb://localhost|127.0.0.1/dh_storefront_market_preview…');
  return m[3];
}

const RETAILERS = [
  { name: 'Lagos Cellar (demo)', slug: 'demo-lagos-cellar', city: 'Lagos', state: 'Lagos', products: [
    ['Demo Naija Red', 'demo-naija-red', 15000], ['Demo Harbour Lager', 'demo-harbour-lager', 1200]] },
  { name: 'Abuja Spirits (demo)', slug: 'demo-abuja-spirits', city: 'Abuja', state: 'FCT', products: [
    ['Demo Abuja Gin', 'demo-abuja-gin', 9800]] },
  { name: 'Soho Cellar (demo)', slug: 'demo-soho-cellar', city: 'London', state: 'England', market: 'GB-ENG', currency: 'GBP', products: [
    ['Demo London Claret', 'demo-london-claret', 24.5], ['Demo Thames Pale Ale', 'demo-thames-pale-ale', 3.75]] },
];

async function seed() {
  const Tenant = require('../models/Tenant');
  const Product = require('../models/Product');
  const SubProduct = require('../models/SubProduct');
  const Size = require('../models/Size');
  const oid = () => new mongoose.Types.ObjectId();
  for (const r of RETAILERS) {
    const tenant = oid();
    await Tenant.collection.insertOne({
      _id: tenant, name: r.name, slug: r.slug, status: 'approved', isActive: true, subscriptionStatus: 'active',
      productCount: r.products.length, revenueModel: 'markup', markupPercentage: 0, defaultCurrency: r.currency || 'NGN',
      address: { city: r.city, state: r.state, country: r.market ? 'GB' : 'NG' }, description: `Demo retailer in ${r.city}.`,
      ...(r.market ? { currency: r.currency, country: 'GB', marketAssignment: { marketId: r.market, version: 1, assignedAt: new Date() } } : {}),
    });
    for (const [name, slug, price] of r.products) {
      const product = oid(), sub = oid(), size = oid();
      await Product.collection.insertOne({
        _id: product, name, slug, type: slug.includes('lager') || slug.includes('ale') ? 'beer' : slug.includes('gin') ? 'gin' : 'wine',
        status: 'approved', isPublished: true, isAlcoholic: true, abv: 12, description: `${name} — demo listing.`,
        images: [{ url: '/images/product/1000x1000.png', isPrimary: true, alt: name }],
      });
      await SubProduct.collection.insertOne({
        _id: sub, tenant, product, sku: `${slug}-sku`, status: 'active', isPublished: true, visibleInOnlineStore: true,
        baseSellingPrice: price, costPrice: price / 2, currency: r.currency || 'NGN', sizes: [size], totalStock: 20, availableStock: 20,
      });
      await Size.collection.insertOne({
        _id: size, tenant, subproduct: sub, size: '75cl', displayName: '75cl', status: 'active', availability: 'available',
        sellingPrice: price, costPrice: price / 2, stock: 20, availableStock: 20, sku: `${slug}-75cl`, currency: r.currency || 'NGN',
      });
    }
  }
}

(async () => {
  const uri = argValue('--uri');
  const dbName = assertDisposable(uri);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000, autoIndex: false, autoCreate: false });
  try {
    if (mongoose.connection.db.databaseName !== dbName) throw new Error('Connected to an unexpected database');
    await mongoose.connection.dropDatabase();
    if (process.argv.includes('--drop')) { console.log(`Dropped ${dbName}`); return; }
    await seed();
    console.log(`Seeded ${dbName}: ${RETAILERS.length} retailers (1 in GB-ENG).`);
  } finally {
    await mongoose.disconnect();
  }
})().catch((err) => { console.error(err.message); process.exit(1); });
