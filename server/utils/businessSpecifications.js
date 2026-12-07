const registry = require('../constants/businessSpecifications.json');
// Per-product-type overrides (e.g. watches inside the fashion industry). A
// listed type uses ONLY its own list; unlisted types use their industry list.
const typeRegistry = require('../constants/businessTypeSpecifications.json');
const { industriesForProductType } = require('../constants/industries');
const allFields = [...new Set([
  ...Object.values(registry).flat(),
  ...Object.values(typeRegistry).flat(),
])];
function fieldsFor(type) {
  if (typeof type === 'string' && Object.prototype.hasOwnProperty.call(typeRegistry, type)) {
    return typeRegistry[type];
  }
  return registry[industriesForProductType(type)?.[0]] || [];
}
function cleanSpecifications(value, type) {
  const out = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
  for (const key of fieldsFor(type)) {
    if (typeof value[key] === 'string' && value[key].trim())
      out[key] = value[key].replace(/<[^>]*>/g, '').trim().slice(0, 1000);
  }
  return out;
}
module.exports = { allFields, fieldsFor, cleanSpecifications };
