'use strict';
const { retailTypes } = require('../constants/generalProductTypes');
const { resolveTenantIndustries } = require('../constants/industries');
const { retailSizeWhereClause } = require('../constants/sizeChannels');
const { calculateSizePricing, applySubProductSale, resolveEffectiveUnitPrice } = require('../utils/pricing');
const types = retailTypes.map((t) => t.value).filter((t) => t.startsWith('fashion_'));
const slots = {
  dress: 'dress',
  bottom: 'bottom',
  bag: 'bag',
  shoes: 'shoes',
  accessory: 'jewellery',
  watch: 'jewellery',
  jewellery: 'jewellery',
};
const categories = {
  dress: 'Dresses',
  bottom: 'Bottoms',
  bag: 'Bags',
  shoes: 'Shoes',
  accessory: 'Accessories',
  watch: 'Watches',
  jewellery: 'Jewellery',
  kids: 'Kids',
  top: 'Tops',
  outerwear: 'Outerwear',
  innerwear: 'Innerwear',
};
const media = (rows) =>
  [
    ...new Set(
      rows.filter((m) => m?.resourceType !== 'video' && /^https:\/\//i.test(m?.url)).map((m) => m.url),
    ),
  ].slice(0, 8);
function eligible(row, participants) {
  const { tenant: t, product: p } = row;
  return Boolean(
    t &&
    p &&
    participants.includes(t.slug) &&
    t.status === 'approved' &&
    ['active', 'trialing'].includes(t.subscriptionStatus) &&
    (t.businessType === 'Fashion Retail' || t.industries?.includes('fashion')) &&
    resolveTenantIndustries(t)?.includes('fashion') &&
    (!t.marketAssignment?.marketId || t.marketAssignment.marketId === 'NG') &&
    (!t.country || ['Nigeria', 'NG'].includes(t.country)) &&
    row.status === 'active' &&
    row.isPublished === true &&
    row.visibleInOnlineStore !== false &&
    p.status === 'approved' &&
    p.isPublished === true &&
    p.catalogKind === 'retail' &&
    types.includes(p.type) &&
    (p.publicationScope === undefined || p.publicationScope === 'canonical') &&
    !p.owningTenant,
  );
}
function publicOffer(row) {
  const { tenant: t, product: p } = row;
  const variants = row.sizes
    .filter(
      (s) =>
        s &&
        String(s.tenant) === String(t._id) &&
        String(s.subproduct) === String(row._id) &&
        s.status === 'active' &&
        (!s.currency || s.currency === 'NGN'),
    )
    .map((s) => {
      const pricing = applySubProductSale(
        calculateSizePricing(s, p, t, row.costPrice ?? 0, row.baseSellingPrice ?? 0),
        row,
      );
      const price = resolveEffectiveUnitPrice(pricing, 1);
      const free = Math.max(0, s.availableStock ?? (s.stock || 0) - (s.reservedStock || 0));
      return {
        id: String(s._id),
        size: s.displayName || s.size,
        colour: s.colorName || s.optionName || 'As shown',
        price,
        stock: ['available', 'low_stock'].includes(s.availability)
          ? Math.min(free, s.maxOrderQuantity || 99, 99)
          : 0,
        image: media([s.image, ...(s.images || [])])[0],
      };
    })
    .filter((v) => Number.isFinite(v.price) && v.price > 0);
  const type = p.type.slice(8);
  const category = p.category?.name?.trim();
  const department =
    type === 'kids' || /^(kids?|children|boys?|girls?)\b/i.test(category || '')
      ? 'Kids'
      : category?.match(/^(women|men)\b/i)?.[0];
  return {
    id: String(row._id),
    product: String(p._id),
    name: p.name,
    brand: p.brand?.name || t.name,
    store: t.slug,
    boutique: t.name,
    location: t.address?.city || t.address?.state || 'Nigeria',
    category: categories[type] || 'Fashion',
    department: department ? department[0].toUpperCase() + department.slice(1).toLowerCase() : 'Fashion',
    slot: slots[type] || 'top',
    logo: media([t.logo])[0],
    description:
      row.shortDescriptionOverride || row.descriptionOverride || p.shortDescription || p.description || '',
    images: media([...(row.imagesOverride || []), ...(p.images || [])]),
    variants,
  };
}
async function catalogue() {
  const participants = (process.env.FASHION_BOUTIQUES || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!participants.length) return [];
  const tenants = await require('../models/Tenant')
    .find({
      slug: { $in: participants },
      status: 'approved',
      subscriptionStatus: { $in: ['active', 'trialing'] },
    })
    .select(
      'slug name logo.url address.city address.state country marketAssignment.marketId industries businessType status subscriptionStatus revenueModel sellingPriceMarkupPercentage markupPercentage commissionPercentage platformMarkupPercentage packMarkupPercentage packCommissionPercentage packRateMinUnits warehouseSettings.marketplaceWarehouse warehouseSettings.marketplaceWarehouses',
    )
    .lean();
  const rows = await require('../models/SubProduct')
    .find({
      tenant: { $in: tenants.map((t) => t._id) },
      isPublished: true,
      status: 'active',
      visibleInOnlineStore: { $ne: false },
    })
    .select(
      'tenant product sizes imagesOverride shortDescriptionOverride descriptionOverride isPublished visibleInOnlineStore status isOnSale saleDiscountValue saleType saleStartDate saleEndDate costPrice baseSellingPrice',
    )
    .sort({ createdAt: -1 })
    .populate({
      path: 'product',
      match: {
        status: 'approved',
        isPublished: true,
        catalogKind: 'retail',
        type: { $in: types },
        publicationScope: { $ne: 'tenant_private' },
      },
      select:
        'name category brand type description shortDescription images catalogKind status isPublished publicationScope owningTenant platformMarkup platformDiscount',
      populate: [
        { path: 'brand', select: 'name' },
        { path: 'category', select: 'name' },
      ],
    })
    .populate({
      path: 'sizes',
      match: { ...retailSizeWhereClause(), status: 'active' },
      select:
        'size displayName colorName optionName tenant subproduct images image status currency availability stock reservedStock availableStock maxOrderQuantity costPrice sellingPrice unitsPerPack sellingPriceMarkupOverridePct commissionPriceOverride packCommissionPriceOverride platformMarkupOverridePct packPlatformMarkupOverridePct discountValue discountType discountStart discountEnd',
    })
    .lean();
  const byId = new Map(tenants.map((t) => [String(t._id), t]));
  const eligibleRows = rows
    .map((row) => ({ ...row, tenant: byId.get(String(row.tenant)) }))
    .filter((row) => eligible(row, participants));
  const scoped = await require('./marketplaceWarehouseStock').scopeOffers(eligibleRows);
  return scoped.map(publicOffer).filter((o) => o.variants.some((v) => v.stock > 0));
}
module.exports = { eligible, publicOffer, catalogue };
