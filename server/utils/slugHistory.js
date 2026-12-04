// server/utils/slugHistory.js
//
// Append-only record of a product's earlier URL slugs (Product.previousSlugs).
// Renaming a product regenerates its slug; without this, every old
// /product/<slug> URL (sitemaps, links, Google's index) became a 404 — see
// docs/seo/gsc-404-trace-2026-12-01.md. The storefront resolves a missed slug
// through GET /api/products/slug-redirect/:slug and 301s to the current one.
// Mutates the product doc; returns true when a new slug was stored.

const MAX_PREVIOUS_SLUGS = 20;

function normalize(slug) {
  return typeof slug === 'string' ? slug.trim().toLowerCase() : '';
}

function captureSlugHistory(product, previousSlug) {
  if (!product) return false;
  const old = normalize(previousSlug);
  const current = normalize(product.slug);
  if (!old || old === current) return false;

  const history = Array.isArray(product.previousSlugs) ? product.previousSlugs.slice() : [];
  // Rename-back rule: the CURRENT slug must never also be a redirect source.
  const kept = history.map(normalize).filter((s) => s && s !== current);
  const exists = kept.includes(old);
  if (!exists) kept.push(old);
  // Keep the most recent entries; the oldest slugs have the least link equity.
  product.previousSlugs = kept.slice(-MAX_PREVIOUS_SLUGS);
  return !exists;
}

module.exports = { captureSlugHistory, MAX_PREVIOUS_SLUGS };
