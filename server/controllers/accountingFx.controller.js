// controllers/accountingFx.controller.js
//
// POST /api/accounting/fx-revaluations { currency, foreignBalance, date? }
// Revalues a currency bank account (e.g. 1110 Bank (USD)) to the real balance at the
// tenant's rate on `date`, posting the gap as FX gain (4200) or loss (6800).
// Logic and rules: services/accounting.fxRevaluation.js.
const asyncHandler = require('../utils/asyncHandler');
const { logPrivilegedAction } = require('../utils/auditLog');
const { revalueCurrencyBank } = require('../services/accounting.fxRevaluation');

exports.createFxRevaluation = asyncHandler(async (req, res) => {
  const { currency, foreignBalance, date } = req.body || {};
  const result = await revalueCurrencyBank({ tenantId: req.tenant._id, currency, foreignBalance, date, userId: req.user._id });
  await logPrivilegedAction(req, 'accounting.fx_revaluation', 'create', {
    targetType: 'JournalEntry', targetId: result.entryId, targetTenantId: req.tenant._id,
  });
  res.status(result.entryId ? 201 : 200).json({ success: true, data: result });
});
