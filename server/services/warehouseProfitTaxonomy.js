const mongoose = require('mongoose');
const { id } = require('./linkedReturns.helpers');
const { activeTenantLabel } = require('../utils/tenantLabel');

const documentIds = values => [...new Set(values.filter(value => mongoose.isObjectIdOrHexString(value)))];

async function withWarehouseProfitTaxonomy(rows, tenant, deps = {}) {
  const listingIds = documentIds(rows.map(row => row.subproductId));
  const listings = listingIds.length
    ? await (deps.SubProduct || require('../models/SubProduct'))
      .find({ tenant, _id: { $in: listingIds } }).select('product sku tenantLabel tenantLabelProduct').lean()
    : [];
  const byListing = new Map(listings.map(listing => [id(listing._id), listing]));
  const productIdFor = row => id(byListing.get(row.subproductId)?.product) || row.productId;
  const productIds = documentIds(rows.map(productIdFor));
  // Product is the shared catalogue. The IDs come from the location's
  // transaction records and its own tenant listings, including archived stock.
  const products = productIds.length
    ? await (deps.Product || require('../models/Product')).find({ _id: { $in: productIds } })
      .select('category subCategory brand').populate('category subCategory brand', 'name').lean()
    : [];
  const taxonomyByProduct = new Map(products.map(product => [id(product._id), taxonomyFor(product)]));
  return rows.map(row => {
    const productId = productIdFor(row);
    const taxonomy = taxonomyByProduct.get(productId);
    return {
      ...row, productId, sku: row.sku || byListing.get(row.subproductId)?.sku || '',
      // The tenant's own listing name (2026-12-15); listings are tenant-scoped above.
      product: (byListing.has(row.subproductId) && activeTenantLabel(byListing.get(row.subproductId))) || row.product,
      ...(taxonomy ? { taxonomy } : {}),
    };
  });
}

function taxonomyFor(product) {
  const taxonomy = {};
  for (const [label, value] of [
    ['category', product.category], ['subcategory', product.subCategory], ['brand', product.brand],
  ]) {
    if (!value) continue;
    taxonomy[`${label}Id`] = id(value);
    if (value.name) taxonomy[`${label}Name`] = value.name;
  }
  return Object.keys(taxonomy).length ? taxonomy : undefined;
}

module.exports = { withWarehouseProfitTaxonomy };
