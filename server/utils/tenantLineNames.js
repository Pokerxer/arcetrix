'use strict';
// Tenant documents (purchase orders, sales orders/quotations, stock transfers)
// show the tenant's OWN listing name (SubProduct.tenantLabel) for every product
// line — spec RESUME-2026-11-17-subproduct-tenant-label, "Documents" 2026-12-14.
//
// Lines keep a name snapshot (subProductName / name). On read, a line whose
// listing has an active tenant label shows that label (the tenant's CURRENT
// name, like order history); lines without a label keep their snapshot, so a
// document's history is unchanged for tenants that never renamed anything.
// Stale labels (listing relinked to another product) are ignored — see
// utils/tenantLabel.js. Tenant read paths only: never storefront/customer.

const SubProduct = require('../models/SubProduct');
const { activeTenantLabel, TENANT_LABEL_SUBPRODUCT_FIELDS } = require('./tenantLabel');

const refId = (ref) => {
  if (!ref) return '';
  if (typeof ref === 'object') return ref._id ? String(ref._id) : String(ref);
  return String(ref);
};

const isProductLine = (line) => !line?.lineType || line.lineType === 'product';

const plain = (doc) => (doc && typeof doc.toObject === 'function' ? doc.toObject() : doc);

/**
 * Map of SubProduct id → active tenant label, for the given ids, scoped to the
 * tenant (a foreign or missing listing never contributes a name).
 */
async function tenantLabelsById(ids, tenantId) {
  const unique = [...new Set(ids.filter(Boolean).map(String))];
  if (!unique.length || !tenantId) return new Map();
  const listings = await SubProduct.find({ _id: { $in: unique }, tenant: tenantId })
    .select(TENANT_LABEL_SUBPRODUCT_FIELDS)
    .lean();
  const labels = new Map();
  for (const sp of listings) {
    const label = activeTenantLabel(sp);
    if (label) labels.set(String(sp._id), label);
  }
  return labels;
}

/**
 * Returns copies of `docs` whose product lines carry the tenant's name.
 * @param {object[]} docs     documents (lean or Mongoose)
 * @param {*}        tenantId the tenant whose labels apply
 * @param {object}   opts     { idKey, nameKey, itemsKey = 'items' }
 */
async function applyTenantLineNames(docs, tenantId, { idKey, nameKey, itemsKey = 'items' }) {
  const list = (docs || []).map(plain);
  const ids = [];
  for (const doc of list) {
    for (const line of doc?.[itemsKey] || []) {
      if (isProductLine(line)) ids.push(refId(line[idKey]));
    }
  }
  const labels = await tenantLabelsById(ids, tenantId);
  if (!labels.size) return list;
  return list.map((doc) => {
    if (!doc || !Array.isArray(doc[itemsKey])) return doc;
    return {
      ...doc,
      [itemsKey]: doc[itemsKey].map((line) => {
        const label = isProductLine(line) ? labels.get(refId(line[idKey])) : null;
        return label && label !== line[nameKey] ? { ...line, [nameKey]: label } : line;
      }),
    };
  });
}

/** Single-document form of applyTenantLineNames. */
async function applyTenantLineName(doc, tenantId, opts) {
  if (!doc) return doc;
  const [named] = await applyTenantLineNames([doc], tenantId, opts);
  return named;
}

/** Field sets per document type. */
const PURCHASE_LINES = { idKey: 'subProductId', nameKey: 'subProductName' };
const TRANSFER_LINES = { idKey: 'subProductId', nameKey: 'subProductName' };
const SALES_LINES = { idKey: 'subproduct', nameKey: 'name' };
// Vendor documents (2026-12-15) keep the same subProductId/subProductName snapshot.
const VENDOR_BILL_LINES = { idKey: 'subProductId', nameKey: 'subProductName' };
const VENDOR_RETURN_LINES = { idKey: 'subProductId', nameKey: 'subProductName' };
const PURCHASE_AGREEMENT_LINES = { idKey: 'subProductId', nameKey: 'subProductName' };

module.exports = {
  applyTenantLineNames,
  applyTenantLineName,
  tenantLabelsById,
  PURCHASE_LINES,
  TRANSFER_LINES,
  SALES_LINES,
  VENDOR_BILL_LINES,
  VENDOR_RETURN_LINES,
  PURCHASE_AGREEMENT_LINES,
};
