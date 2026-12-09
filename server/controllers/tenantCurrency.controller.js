'use strict';
/**
 * The tenant's own currency (Settings → General in Arcetrix Core).
 *
 * GET  /api/tenants/currency  → { currency, symbol, supported[] }
 * PUT  /api/tenants/currency  { currency }
 *
 * Tenant scope comes from the JWT (attachTenant/requireOwnTenant) — never the
 * body. Changing currency relabels; it never converts stored amounts. The POS
 * symbol and the purchases default follow, so receipts and new POs agree.
 */
const Tenant = require('../models/Tenant');
const { CURRENCIES, isSupportedCurrency, currencySymbol } = require('../constants/currencies');
const { forgetTenantCurrency } = require('../plugins/tenantCurrencyDefault');

const tenantIdOf = (req) => req.tenant?._id || req.user?.tenant?._id || req.user?.tenant;

exports.read = async (req, res) => {
  const tenant = await Tenant.findById(tenantIdOf(req)).select('defaultCurrency').lean();
  if (!tenant) return res.status(404).json({ success: false, message: 'Tenant not found' });
  const currency = tenant.defaultCurrency || 'NGN';
  res.json({ success: true, data: { currency, symbol: currencySymbol(currency), supported: CURRENCIES } });
};

exports.update = async (req, res) => {
  const raw = req.body?.currency;
  if (!isSupportedCurrency(raw)) {
    return res.status(400).json({ success: false, message: 'Choose a supported currency.' });
  }
  const currency = raw.toUpperCase();
  const tenantId = tenantIdOf(req);
  const tenant = await Tenant.findByIdAndUpdate(
    tenantId,
    {
      $set: {
        defaultCurrency: currency,
        'posSettings.currencySymbol': currencySymbol(currency),
        'purchaseSettings.defaultCurrency': currency,
      },
    },
    { new: true, runValidators: true }
  ).select('defaultCurrency');
  if (!tenant) return res.status(404).json({ success: false, message: 'Tenant not found' });
  forgetTenantCurrency(tenantId);
  res.json({ success: true, data: { currency, symbol: currencySymbol(currency) } });
};
