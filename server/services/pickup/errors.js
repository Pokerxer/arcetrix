'use strict';
// Pickup API error: { success:false, code, message, ...extra } on the wire.
class PickupError extends Error {
  constructor(statusCode, code, message, extra = {}) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.extra = extra;
  }
}
/** L4: every query param must be one plain string (?a=1&a=2 / ?a[x]=1 → 400, never a 500). */
function assertStringQuery(query = {}) {
  for (const [k, v] of Object.entries(query || {})) {
    if (v !== undefined && typeof v !== 'string') throw new PickupError(400, 'VALIDATION_ERROR', `${k} must be a single value`);
  }
  return query || {};
}
module.exports = { PickupError, assertStringQuery };
