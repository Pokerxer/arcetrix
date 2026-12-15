'use strict';
// Fail-closed parity rule (coordinator decision 2026-12-14): the live POS price
// is NOT a verified shelf price when any active POS promotion, Buy-X-Get-Y or
// pricelist price rule could apply to that variant at that shop. A manual
// shelf record (which can carry the promo price) must cover it instead.
// "Could apply" is read broadly: category/brand-scoped promos, pricelist
// restrictions and quantity thresholds are all treated as applying.

const inWindow = (start, end, now) =>
  !(start && new Date(start) > now) && !(end && new Date(end) < now);
const ids = (list) => (Array.isArray(list) ? list.map((x) => String(x?._id || x)) : []);

function promoApplies(applyTo, productId) {
  const products = ids(applyTo?.products);
  const categories = ids(applyTo?.categories);
  const brands = ids(applyTo?.brands);
  if (!products.length && !categories.length && !brands.length) return true;
  if (categories.length || brands.length) return true; // cannot cheaply rule out → fail closed
  return products.includes(String(productId));
}

/**
 * @param {object} p
 * @param {object} p.tenant           needs posSettings.{promotionsEnabled,promotions,buyXGetY}
 * @param {string} p.productId        central Product id of the listing
 * @param {string} p.subProductId
 * @param {Array|null} p.pricelistRules  rules of the shop's resolved pricelist; null = unknown
 * @param {Date} [p.now]
 * @returns {boolean} true when the live POS price may differ from the till price
 */
function posPromotionRisk({ tenant, productId, subProductId, pricelistRules, now = new Date() }) {
  const s = tenant?.posSettings || {};
  if (s.promotionsEnabled !== false) {
    for (const p of s.promotions || []) {
      if (p.active !== false && p.availableOn?.pos !== false && inWindow(p.startDate, p.endDate, now)
        && promoApplies(p.applyTo, productId)) return true;
    }
    for (const b of s.buyXGetY || []) {
      if (b.active === false || b.availableOn?.pos === false || !inWindow(b.validFrom, b.validTo, now)) continue;
      const scoped = [...ids(b.buyProducts), ...ids(b.getProducts)];
      if (!scoped.length || scoped.includes(String(productId))) return true;
    }
  }
  if (pricelistRules === null || pricelistRules === undefined) return true;
  return pricelistRules.some((r) => inWindow(r.startDate, r.endDate, now)
    && (!r.subProduct || String(r.subProduct?._id || r.subProduct) === String(subProductId)));
}

/** Rules of the pricelist the till would use at this shop; null when unknown. */
async function loadPricelistRules(tenant, shop) {
  try {
    const { resolveShopPricelist } = require('../pricelist.service');
    const { resolved } = await resolveShopPricelist(tenant, tenant._id, String(shop._id));
    return Array.isArray(resolved?.rules) ? resolved.rules : [];
  } catch {
    return null;
  }
}

module.exports = { posPromotionRisk, loadPricelistRules, promoApplies };
