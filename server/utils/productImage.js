'use strict';

// Product images are stored in three different shapes across this codebase:
//   p.image        — a bare URL string
//   p.images[0]    — a bare URL string
//   p.images[0]    — { url, alt, isPrimary }
//
// This is the ONE normaliser. Anything that needs "the image for this product"
// calls it; nothing re-implements the shape checks. A consumer that handles
// only one shape silently drops every product stored in the other two — which
// is exactly how the Merchant Center feed first came out empty.
function productImageUrl(p) {
  if (!p) return null;

  if (typeof p.image === 'string' && p.image) return p.image;

  const list = Array.isArray(p.images) ? p.images : [];

  // Google wants the main image, and the object shape says which one that is.
  const primary = list.find((i) => i && typeof i === 'object' && i.isPrimary && typeof i.url === 'string' && i.url);
  if (primary) return primary.url;

  const first = list[0];
  if (typeof first === 'string' && first) return first;
  if (first && typeof first === 'object' && typeof first.url === 'string' && first.url) return first.url;

  return null;
}

module.exports = { productImageUrl };
