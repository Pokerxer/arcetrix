// server/utils/nameAliases.js
//
// Append-only rename chain on Product.nameAliases (spec
// docs/superpowers/specs/2026-11-17-subproduct-tenant-label-and-rename-aliases-design.md).
// Every platform-admin rename captures the previous name so the SubProduct
// link-by-name guard keeps resolving names tenants still type. Mutates the
// product doc; returns true when a new alias was stored.

function captureNameAlias(product, previousName) {
  if (!product) return false;
  const trimmed = typeof previousName === 'string' ? previousName.trim() : '';
  if (!trimmed) return false;

  const currentKey = String(product.name || '').trim().toLowerCase();
  if (currentKey && trimmed.toLowerCase() === currentKey) return false;

  const aliases = Array.isArray(product.nameAliases) ? product.nameAliases.slice() : [];
  // Rename-back rule: an alias equal to the CURRENT name must never survive.
  const kept = aliases.filter(
    (alias) => String(alias || '').trim().toLowerCase() !== currentKey
  );
  const exists = kept.some(
    (alias) => String(alias || '').trim().toLowerCase() === trimmed.toLowerCase()
  );
  if (!exists) kept.push(trimmed);
  product.nameAliases = kept;
  return !exists;
}

module.exports = { captureNameAlias };
