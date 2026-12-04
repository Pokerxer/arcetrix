#!/usr/bin/env node
// READ-ONLY. Phase 6 location billing (owner decisions 2026-12-03): lists every
// tenant that already holds `extra_shop` add-ons (bought as POS registers under
// the old rule) or is over the new shop / register / warehouse allowance, for
// MANUAL review. Writes nothing. Usage: node scripts/auditLocationBilling.js
require('dotenv').config();
const mongoose = require('mongoose');
const Tenant = require('../models/Tenant');
const { addOnQuantity } = require('../config/erm-plans');
const { loadLocationUsage, locationAllowance } = require('../services/locationBilling.service');

(async () => {
  await mongoose.connect(process.env.MONGODB_URI || process.env.MONGO_URI);
  const tenants = await Tenant.find({}).select('name slug plan addOns posSettings subscriptionStatus').lean();
  const rows = [];
  for (const tenant of tenants) {
    const usage = await loadLocationUsage(tenant);
    const allowance = locationAllowance(tenant);
    const over = ['shops', 'registers', 'warehouses'].filter(key => usage[key] > allowance[key]);
    const boughtShops = addOnQuantity(tenant, 'extra_shop');
    if (!boughtShops && !over.length) continue;
    rows.push({
      tenant: tenant.name || tenant.slug, id: String(tenant._id), plan: tenant.plan, status: tenant.subscriptionStatus,
      extraShopAddOns: boughtShops, extraWarehouseAddOns: addOnQuantity(tenant, 'extra_warehouse'),
      shops: `${usage.shops}/${allowance.shops}`, registers: `${usage.registers}/${allowance.registers}`,
      warehouses: `${usage.warehouses}/${allowance.warehouses}`, over: over.join(', ') || '—',
    });
  }
  console.log(`Tenants checked: ${tenants.length}. Needing review: ${rows.length}.`);
  if (rows.length) console.table(rows);
  await mongoose.disconnect();
})().catch(error => { console.error(error.message); process.exit(1); });
