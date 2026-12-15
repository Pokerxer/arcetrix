'use strict';
// Read/validate the PickupConfig singleton. Reading never writes.
const PickupConfig = require('../../models/PickupConfig');
const { DEFAULTS } = PickupConfig;

const FIELDS = {
  minMarginMinor: [0, 100000000],
  feeEstimateBps: [0, 10000],
  feeEstimateCapMinor: [0, 100000000],
  confirmDeadlineMinutes: [5, 10080],
  graceMinutes: [0, 10080],
  paymentLinkTtlMinutes: [1, 1440],
  shelfFreshDays: [1, 90],
};

async function getConfig() {
  const doc = await PickupConfig.findById('global').lean();
  const out = { ...DEFAULTS };
  for (const key of Object.keys(FIELDS)) if (doc && Number.isSafeInteger(doc[key])) out[key] = doc[key];
  out.updatedAt = doc?.updatedAt ?? null;
  out.expiryLastRunAt = doc?.expiryLastRunAt ?? null;
  return out;
}

/** Validates a partial update → {key: value}. Throws {statusCode 400, code INVALID_CONFIG}. */
function validateConfigPatch(body = {}) {
  const patch = {};
  for (const [key, [min, max]] of Object.entries(FIELDS)) {
    if (body[key] === undefined) continue;
    const v = body[key];
    if (!Number.isSafeInteger(v) || v < min || v > max) {
      const err = new Error(`${key} must be a whole number from ${min} to ${max}`);
      err.statusCode = 400; err.code = 'INVALID_CONFIG'; err.field = key;
      throw err;
    }
    patch[key] = v;
  }
  if (!Object.keys(patch).length) {
    const err = new Error('No config fields to update');
    err.statusCode = 400; err.code = 'INVALID_CONFIG';
    throw err;
  }
  return patch;
}

module.exports = { getConfig, validateConfigPatch, DEFAULTS, CONFIG_FIELDS: Object.keys(FIELDS) };
