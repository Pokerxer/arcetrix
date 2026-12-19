'use strict';
// Validates a delivery/business address against one market's rules. Does not geocode.
function normalizePostcode(market, raw) {
  if (raw == null) return '';
  let pc = String(raw).trim().replace(/\s+/g, ' ');
  if (market.address.postcode.uppercase) pc = pc.toUpperCase();
  if (market.country === 'GB') pc = pc.replace(/\s/g, '').replace(/^(.+)(\d[A-Z]{2})$/, '$1 $2');
  return pc;
}

function validateAddress(market, address = {}) {
  const errors = [];
  const normalized = { ...address, country: String(address.country || '').toUpperCase() };
  if (normalized.country !== market.country) errors.push({ field: 'country', code: 'ADDRESS_COUNTRY_MISMATCH' });
  normalized.postcode = normalizePostcode(market, address.postcode);
  for (const field of market.address.requiredFields)
    if (!String(normalized[field] ?? '').trim()) errors.push({ field, code: 'ADDRESS_FIELD_REQUIRED' });
  const { required, pattern } = market.address.postcode;
  if (normalized.postcode && !new RegExp(pattern).test(normalized.postcode))
    errors.push({ field: 'postcode', code: 'ADDRESS_POSTCODE_INVALID' });
  else if (required && !normalized.postcode && !errors.some((e) => e.field === 'postcode'))
    errors.push({ field: 'postcode', code: 'ADDRESS_FIELD_REQUIRED' });
  return { ok: errors.length === 0, errors, normalized };
}

module.exports = { validateAddress, normalizePostcode };
