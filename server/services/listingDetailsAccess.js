const mongoose = require('mongoose');
const Product = require('../models/Product');
const SubProduct = require('../models/SubProduct');
const Warehouse = require('../models/Warehouse');
const WarehouseStock = require('../models/WarehouseStock');
const { escapeRegex } = require('../utils/escapeRegex');
const { tenantLabelSearchClause, withTenantProductName } = require('../utils/tenantLabel');
const { ForbiddenError, NotFoundError, ValidationError } = require('../utils/errors');
const { loadWarehouseAccess } = require('./warehouseAccess');

const fieldLengths = {
  shortDescriptionOverride: 280,
  descriptionOverride: 5000,
  metaTitle: 60,
  metaDescription: 160,
  seoH1: 100,
};
const details = Object.keys(fieldLengths).join(' ');

function mayAccessListingDetails(user, edit = false) {
  if (['tenant_owner', 'tenant_admin'].includes(user.role)) return true;
  if (user.role !== 'tenant_staff') return false;
  return user.customPermissions?.includes('subproducts:write')
    || (!edit && user.customPermissions?.includes('subproducts:read'));
}

function listingChanges(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || !Object.keys(body).length) {
    throw new ValidationError('Supply listing details to edit');
  }
  return Object.fromEntries(Object.entries(body).map(([field, value]) => {
    if (!Object.hasOwn(fieldLengths, field)) throw new ValidationError('Only listing details can be changed here');
    if (typeof value !== 'string' || value.trim().length > fieldLengths[field]) {
      throw new ValidationError(`Invalid value for ${field}`);
    }
    return [field, value.trim()];
  }));
}

function listingQuantities(rows, warehouseIds) {
  const allowed = new Set(warehouseIds);
  const byListing = new Map();
  for (const row of rows) {
    const warehouse = String(row.warehouse);
    if (!allowed.has(warehouse)) continue;
    const id = String(row.subProduct);
    let byWarehouse = byListing.get(id);
    if (!byWarehouse) byListing.set(id, byWarehouse = new Map());
    const quantity = byWarehouse.get(warehouse) ?? { warehouse, onHand: 0, available: 0 };
    quantity.onHand += row.currentQuantity || 0;
    quantity.available += Math.max(0, (row.currentQuantity || 0) - (row.reservedQuantity || 0));
    byWarehouse.set(warehouse, quantity);
  }
  return new Map([...byListing].map(([id, perWarehouse]) => [id, [...perWarehouse.values()]]));
}

async function getListingDetails(user, tenant, query) {
  if (!mayAccessListingDetails(user)) throw new ForbiddenError('Listing access is required');
  const page = Math.min(10000, Math.max(1, Number.parseInt(query.page, 10) || 1));
  const limit = 20;
  const filter = { tenant, status: { $ne: 'archived' } };
  if (typeof query.search === 'string' && query.search.trim()) {
    const search = new RegExp(escapeRegex(query.search.trim().slice(0, 100)), 'i');
    const products = await Product.find({ name: search }).select('_id').lean();
    // The tenant's own listing name is searchable too (2026-12-19).
    filter.$or = [{ sku: search }, { product: { $in: products.map(product => product._id) } }, tenantLabelSearchClause(search)];
  }
  const [rawListings, count, access] = await Promise.all([
    SubProduct.find(filter).select(`sku product tenantLabel tenantLabelProduct ${details}`).populate('product', 'name').sort({ sku: 1, _id: 1 })
      .skip((page - 1) * limit).limit(limit).lean(),
    SubProduct.countDocuments(filter),
    loadWarehouseAccess(user, ['stock:view']),
  ]);
  // Shown under the tenant's own name; catalogue name kept as product.platformName.
  const listings = rawListings.map(withTenantProductName);
  const warehouseIds = access['stock:view'];
  const canEdit = Boolean(mayAccessListingDetails(user, true));
  if (!warehouseIds.length) return { listings, page, count, canEdit, canExportStock: false };
  const [rows, warehouses] = await Promise.all([
    WarehouseStock.find({ tenant, warehouse: { $in: warehouseIds }, subProduct: { $in: listings.map(listing => listing._id) } })
      .select('warehouse subProduct currentQuantity reservedQuantity').lean(),
    Warehouse.find({ tenant, _id: { $in: warehouseIds } }).select('name').sort('name').lean(),
  ]);
  const quantities = listingQuantities(rows, warehouses.map(warehouse => String(warehouse._id)));
  return {
    listings: listings.map(listing => {
      const byWarehouse = new Map((quantities.get(String(listing._id)) ?? []).map(row => [row.warehouse, row]));
      return {
        ...listing,
        quantities: warehouses.map(warehouse => {
          const amount = byWarehouse.get(String(warehouse._id));
          return {
            warehouseId: warehouse._id, warehouse: warehouse.name,
            onHand: amount?.onHand ?? 0, available: amount?.available ?? 0,
          };
        }),
      };
    }),
    page, count, canEdit, canExportStock: warehouses.length > 0,
  };
}

async function updateListingDetails(user, tenant, id, input) {
  if (!mayAccessListingDetails(user, true)) throw new ForbiddenError('Listing edit access is required');
  if (!mongoose.isObjectIdOrHexString(id)) throw new ValidationError('Invalid listing ID');
  const changes = listingChanges(input);
  const updated = await SubProduct.updateOne({ _id: id, tenant, status: { $ne: 'archived' } }, { $set: changes }, { runValidators: true });
  if (!updated.matchedCount) throw new NotFoundError('Listing not found');
  return Object.keys(changes);
}

module.exports = { listingChanges, listingQuantities, getListingDetails, updateListingDetails };
