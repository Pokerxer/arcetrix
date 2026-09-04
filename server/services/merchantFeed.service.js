'use strict';

// Google Merchant Center product feed (RSS 2.0 + the g: namespace).
//
// The price MUST equal the price the storefront shows. A mismatch is a
// Merchant Center suspension, and this repo has a history of price bugs caused
// by second copies of the pricing math — so this file calls the canonical
// calculateSizePricing() and never does arithmetic of its own.

const { calculateSizePricing } = require('../utils/pricing');
const { productImageUrl } = require('../utils/productImage');

const XML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };

function escapeXml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (c) => XML_ESCAPES[c]);
}

// Most specific image first: a sub-product override beats the sub-product's
// own images, which beat the parent product's. Each candidate goes through the
// shared normaliser because all three can be strings or { url } objects.
function firstImage(product, subProduct) {
  return productImageUrl({ images: subProduct?.imagesOverride })
      || productImageUrl(subProduct)
      || productImageUrl(product)
      || null;
}

/**
 * One feed row, or null when the row is not listable.
 * Google rejects items with no price or no image, so those are dropped rather
 * than published broken. Zero stock is listed as out_of_stock — delisting and
 * relisting churns the item's history.
 */
function buildFeedItem({ product, subProduct, size, tenant, siteUrl }) {
  if (!product || !size) return null;

  const pricing = calculateSizePricing(size, product, tenant);
  const price = Number(pricing?.finalPrice);
  if (!Number.isFinite(price) || price <= 0) return null;

  const image = firstImage(product, subProduct);
  if (!image) return null;

  const slug = product.slug || product._id;
  const title = [product.name, size.size].filter(Boolean).join(' — ');

  return {
    id: String(size._id),
    title,
    description: product.description || title,
    link: `${String(siteUrl).replace(/\/$/, '')}/product/${slug}`,
    imageLink: image,
    availability: Number(size.stock) > 0 ? 'in_stock' : 'out_of_stock',
    price: `${price.toFixed(2)} NGN`,
    brand: product.brandName || product.brand?.name || 'DrinksHarbour',
    condition: 'new',
    gtin: size.gtin || product.gtin || null,
    mpn: String(size._id),
  };
}

function itemXml(item) {
  const lines = [
    `    <g:id>${escapeXml(item.id)}</g:id>`,
    `    <g:title>${escapeXml(item.title)}</g:title>`,
    `    <g:description>${escapeXml(item.description)}</g:description>`,
    `    <g:link>${escapeXml(item.link)}</g:link>`,
    `    <g:image_link>${escapeXml(item.imageLink)}</g:image_link>`,
    `    <g:availability>${escapeXml(item.availability)}</g:availability>`,
    `    <g:price>${escapeXml(item.price)}</g:price>`,
    `    <g:brand>${escapeXml(item.brand)}</g:brand>`,
    `    <g:condition>${escapeXml(item.condition)}</g:condition>`,
    `    <g:mpn>${escapeXml(item.mpn)}</g:mpn>`,
  ];
  // Omit identifiers entirely rather than sending empty ones.
  if (item.gtin) lines.push(`    <g:gtin>${escapeXml(item.gtin)}</g:gtin>`);
  else lines.push('    <g:identifier_exists>no</g:identifier_exists>');

  return `  <item>\n${lines.join('\n')}\n  </item>`;
}

function buildFeedXml({ items, siteUrl, title }) {
  const body = (items || []).filter(Boolean).map(itemXml).join('\n');
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">',
    '<channel>',
    `  <title>${escapeXml(title)}</title>`,
    `  <link>${escapeXml(siteUrl)}</link>`,
    `  <description>${escapeXml(title)} product feed</description>`,
    body,
    '</channel>',
    '</rss>',
    '',
  ].filter((l) => l !== '').join('\n');
}

module.exports = { escapeXml, buildFeedItem, buildFeedXml };
