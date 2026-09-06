'use strict';

const asyncHandler = require('express-async-handler');
const Product      = require('../models/Product');
const { buildCatalogueVisibilityQuery } = require('../services/product.service');
const { buildFeedItem, buildFeedXml } = require('../services/merchantFeed.service');
const { normalizeUrl } = require('../utils/frontendUrl');

/**
 * The public origin every feed link is built from.
 *
 * Read per-request rather than at module load, and validated rather than
 * defaulted: FRONTEND_URL is known to be unset in the production backend, and
 * a defaulted or localhost origin would publish unreachable links to Google
 * for the entire catalogue. Returning null here makes the endpoint fail loudly
 * instead of serving 617 broken items.
 */
function resolveFeedSiteUrl(env = process.env) {
  // Normalising is delegated to utils/frontendUrl.js rather than reimplemented.
  // Production is known to set FRONTEND_URL without a scheme — the exact value
  // that broke Korapay — and a private second copy of this parsing would leave
  // payments working while the feed served a bare 503 for a reason no log
  // explains. normalizeUrl() also strips stray quotes and rejects non-http(s).
  const normalized = normalizeUrl(env.FEED_SITE_URL) || normalizeUrl(env.FRONTEND_URL);
  if (!normalized) return null;

  // Feed-specific, and NOT part of normalizeUrl: a localhost origin is correct
  // for Korapay in dev but would publish 617 dead links to Merchant Center.
  const host = new URL(normalized).hostname;
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1' || host.endsWith('.local')) return null;

  return normalized;
}

// Exactly the storefront's rule — `buildCatalogueVisibilityQuery` with its
// defaults IS the storefront contract (approved AND published). Re-exported so
// a test can assert the two are the same rather than two copies that drift.
// Publishing a product Google can send shoppers to but the storefront will not
// show is both a Merchant Center violation and a dead end for the customer.
function feedVisibilityFilter() {
  return buildCatalogueVisibilityQuery();
}

/**
 * GET /api/feeds/google-merchant.xml
 * Public. Merchant Center fetches this on a schedule.
 *
 * The pricing tenant is the SUB-PRODUCT's tenant: a listing is owned by the
 * tenant that created it, and the tenant supplies the revenue model the price
 * is derived from.
 */
const getGoogleMerchantFeed = asyncHandler(async (req, res) => {
  const SITE_URL = resolveFeedSiteUrl();
  if (!SITE_URL) {
    // Never serve a feed of unreachable links — Google would reject the items
    // and the account takes the reputational hit.
    return res.status(503).type('text/plain').send(
      'Feed unavailable: set FEED_SITE_URL (or FRONTEND_URL) to the public storefront origin.'
    );
  }

  const products = await Product.find(feedVisibilityFilter())
    .populate({
      path: 'subProducts',
      populate: [
        { path: 'sizes', model: 'Size' },
        { path: 'tenant', model: 'Tenant' },
      ],
    })
    .lean();

  const items = [];
  for (const product of products) {
    for (const subProduct of product.subProducts || []) {
      for (const size of subProduct.sizes || []) {
        items.push(buildFeedItem({
          product,
          subProduct,
          size,
          tenant: subProduct.tenant || product.tenant,
          siteUrl: SITE_URL,
        }));
      }
    }
  }

  const xml = buildFeedXml({ items, siteUrl: SITE_URL, title: 'DrinksHarbour' });

  res.set('Content-Type', 'application/xml; charset=utf-8');
  res.set('Cache-Control', 'public, max-age=3600');
  res.send(xml);
});

module.exports = { feedVisibilityFilter, resolveFeedSiteUrl, getGoogleMerchantFeed };
