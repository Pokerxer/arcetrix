'use strict';
/**
 * Mongoose plugin: a NEW document whose `currency` was left at the schema
 * default ('NGN') takes its tenant's currency (Tenant.defaultCurrency) instead.
 * An explicitly supplied currency always wins, and existing documents are never
 * touched — so real foreign-currency POs/bills keep their own currency.
 *
 * Applied to Core's tenant-owned money records (POs, bills, sales, invoices,
 * products, transfers…). See constants/currencies.js for what stays NGN.
 */
const { DEFAULT_CURRENCY, isSupportedCurrency } = require('../constants/currencies');

const TTL_MS = 60 * 1000;
const cache = new Map(); // tenantId -> { code, at }

async function tenantCurrency(tenantId) {
  if (!tenantId) return null;
  const key = String(tenantId._id || tenantId);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.code;
  const mongoose = require('mongoose');
  // No live connection (unit tests with mocked models): never buffer a query.
  if (mongoose.connection.readyState !== 1 || !mongoose.isValidObjectId(key)) return DEFAULT_CURRENCY;
  let code = DEFAULT_CURRENCY;
  try {
    const Tenant = mongoose.models.Tenant || require('../models/Tenant');
    const t = await Tenant.findById(key).select('defaultCurrency').lean();
    if (t && isSupportedCurrency(t.defaultCurrency)) code = t.defaultCurrency.toUpperCase();
  } catch {
    return DEFAULT_CURRENCY; // a failed lookup must never block a money flow
  }
  cache.set(key, { code, at: Date.now() });
  return code;
}

/** Drop the cached code after a tenant changes currency. */
function forgetTenantCurrency(tenantId) {
  if (tenantId) cache.delete(String(tenantId._id || tenantId));
}

function tenantCurrencyDefault(schema, { path = 'currency', tenantPath = 'tenant' } = {}) {
  schema.pre('validate', async function applyTenantCurrency() {
    if (!this.isNew || !this.$isDefault || !this.$isDefault(path)) return;
    const tenantId = this.get(tenantPath);
    if (!tenantId) return;
    try {
      const code = await tenantCurrency(tenantId);
      if (code && code !== this.get(path)) this.set(path, code);
    } catch {
      /* lookup failure keeps the schema default — never block a save */
    }
  });
}

module.exports = tenantCurrencyDefault;
module.exports.tenantCurrency = tenantCurrency;
module.exports.forgetTenantCurrency = forgetTenantCurrency;
