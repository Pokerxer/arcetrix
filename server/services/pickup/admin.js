'use strict';
// Platform-admin pickup service (contract §3.1 + §3.4). Controllers stay thin.
// Every read/write is scoped by the tenantId in the path AND the shop must be
// one of that tenant's posSettings.shops — no cross-tenant joins.
const mongoose = require('mongoose');
const Tenant = require('../../models/Tenant');
const SubProduct = require('../../models/SubProduct');
require('../../models/Product'); // registered for populate('product')
require('../../models/Size'); // registered for populate('sizes')
const PickupConfig = require('../../models/PickupConfig');
const PickupBranch = require('../../models/PickupBranch');
const PickupVariant = require('../../models/PickupVariant');
const PickupReservation = require('../../models/PickupReservation');
const AuditLog = require('../../models/AuditLog');
const { getConfig, validateConfigPatch } = require('./config');
const { normaliseAgreement, PickupPricingError } = require('./pricing');
const {
  evaluateVariant, posPriceMinorFor, loadStockUnits, stockPacksFrom,
} = require('./eligibility');
const {
  computeBranchChecks, branchState, shopHasStaffGrant, isPaymentProviderConfigured,
} = require('./branchChecks');
const { writeAudit } = require('./audit');

const { UNPAID_OPEN, AWAITING_PAYMENT, PAID_OPEN } = PickupReservation;
const OID = /^[a-f\d]{24}$/i;
const ELIGIBILITY_FILTERS = ['all', 'eligible', 'ineligible', 'not_approved', 'approved', 'paused'];
const SIZE_SELECT = 'size displayName sellingPrice costPrice unitsPerPack';
const SP_SELECT = 'product sizes sku status basePriceBeforePricelist baseSellingPrice costPrice';

const { PickupError, assertStringQuery } = require('./errors');
const { posPromotionRisk, loadPricelistRules } = require('./posPromotions');

// ── input helpers ────────────────────────────────────────────────────────────

function requireReason(body) {
  const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
  if (!reason || reason.length > 500) {
    throw new PickupError(400, 'REASON_REQUIRED', 'A reason (1–500 characters) is required for every pickup change.');
  }
  return reason;
}

function parseVariantKey(key) {
  const parts = String(key || '').split(':');
  const packQty = Number(parts[2]);
  if (parts.length !== 3 || !OID.test(parts[0]) || !OID.test(parts[1]) || !Number.isSafeInteger(packQty) || packQty < 1 || packQty > 100) {
    throw new PickupError(404, 'VARIANT_NOT_FOUND', 'Variant not found');
  }
  return { subProductId: parts[0].toLowerCase(), sizeId: parts[1].toLowerCase(), packQty };
}

const variantKeyOf = (sp, size, packQty) => `${sp}:${size}:${packQty}`;

const pickupEnabled = (tenant) => tenant?.pickup?.enabled === true;
// L6: same meaning as the Tenant `isActive` virtual (approved + active/trialing
// subscription; lean() drops virtuals, so it is recomputed here). A stored
// isActive:false also refuses. Fail closed: no status → inactive.
const tenantActive = (t) => t?.status === 'approved' && t?.isActive !== false
  && (t?.subscriptionStatus == null || ['active', 'trialing'].includes(t.subscriptionStatus));
/** Vendor gate for NEW pickup business: switched on AND an active tenant. */
const vendorGateOpen = (t) => pickupEnabled(t) && tenantActive(t);

// ── context ──────────────────────────────────────────────────────────────────

async function loadTenant(tenantId) {
  if (!OID.test(String(tenantId))) throw new PickupError(404, 'TENANT_NOT_FOUND', 'Tenant not found');
  const tenant = await Tenant.findById(tenantId)
    .select('name status subscriptionStatus isActive pickup posSettings.shops posSettings.promotionsEnabled posSettings.promotions posSettings.buyXGetY revenueModel commissionPercentage markupPercentage')
    .lean();
  if (!tenant) throw new PickupError(404, 'TENANT_NOT_FOUND', 'Tenant not found');
  return tenant;
}

function findShop(tenant, shopId) {
  const shop = OID.test(String(shopId))
    ? (tenant.posSettings?.shops || []).find((s) => String(s._id) === String(shopId).toLowerCase())
    : null;
  if (!shop) throw new PickupError(404, 'BRANCH_NOT_FOUND', 'Branch not found');
  return shop;
}

/** Gate = vendor on ∧ branch enabled ∧ every readiness check except eligible_variant. */
async function branchGate({ tenant, shop, branch }) {
  const checks = computeBranchChecks({
    vendorEnabled: vendorGateOpen(tenant),
    tenantActive: tenantActive(tenant),
    shop,
    branch,
    hasStaffGrant: await shopHasStaffGrant({ tenantId: tenant._id, shop }),
    providerReady: isPaymentProviderConfigured(),
    eligibleVariantCount: 0,
  });
  const gateOk = checks.filter((c) => c.key !== 'eligible_variant').every((c) => c.ok);
  return { checks, branchOn: vendorGateOpen(tenant) && !!branch?.enabled && gateOk };
}

async function buildContext(tenantId, shopId) {
  const tenant = await loadTenant(tenantId);
  const shop = findShop(tenant, shopId);
  const [config, branch] = await Promise.all([
    getConfig(),
    PickupBranch.findOne({ tenant: tenant._id, shopId: String(shop._id) }).lean(),
  ]);
  const gate = await branchGate({ tenant, shop, branch });
  const pricelistRules = await loadPricelistRules(tenant, shop);
  return { tenant, shop, branch, config, now: new Date(), pricelistRules, ...gate };
}

/** Live POS price unless a POS promotion/price rule could change the till price (fail closed). */
function livePosPrice(ctx, sp, size, packQty) {
  if (!sp || !size) return null;
  if (posPromotionRisk({ tenant: ctx.tenant, productId: sp.product?._id || sp.product, subProductId: sp._id, pricelistRules: ctx.pricelistRules, now: ctx.now })) return null;
  return posPriceMinorFor({ tenant: ctx.tenant, shop: ctx.shop, subProduct: sp, size, packQty });
}

// ── rows ─────────────────────────────────────────────────────────────────────

function sizeLabelOf(size) { return size?.displayName || size?.size || ''; }
function packLabelOf(packQty) { return packQty === 1 ? 'Single' : `Pack of ${packQty}`; }

function agreementView(a) {
  if (!a?.model) return null;
  return {
    model: a.model, ratePct: a.ratePct ?? null, fixedMinor: a.fixedMinor ?? null,
    tradeMinor: a.tradeMinor ?? null, markupMinor: a.markupMinor ?? null,
    version: a.version ?? 0, vendorAcceptedAt: a.vendorAcceptedAt ?? null,
  };
}

function buildRow(ctx, { sp, size, packQty, variant, stockUnits, agreementOverride }) {
  const posPriceMinor = livePosPrice(ctx, sp, size, packQty);
  const stock = stockPacksFrom(stockUnits, packQty);
  const result = evaluateVariant({
    vendorEnabled: vendorGateOpen(ctx.tenant),
    branchOn: ctx.branchOn,
    variant,
    posPriceMinor,
    stockPacks: stock,
    quantity: 1,
    config: ctx.config,
    now: ctx.now,
    agreementOverride,
  });
  const p = result.pricing;
  return {
    row: {
      variantKey: variantKeyOf(sp?._id || variant.subProduct, size?._id || variant.size, packQty),
      subProductId: String(sp?._id || variant.subProduct),
      sizeId: String(size?._id || variant.size),
      packQty,
      productName: sp?.product?.name || (sp ? sp.sku || '' : 'Unavailable listing'),
      sizeLabel: sizeLabelOf(size),
      packLabel: packLabelOf(packQty),
      posPriceMinor,
      shelf: result.shelf.verified
        ? { priceMinor: result.shelf.promoMinor ?? result.shelf.baseMinor, verifiedAt: result.shelf.verifiedAt, source: result.shelf.source }
        : null,
      pickupPriceMinor: p ? p.pickupPriceMinor : null,
      vendorPayoutMinor: p ? p.vendorPayoutMinor : null,
      commissionMinor: p ? p.commissionMinor : null,
      feeEstimateMinor: p ? p.feeEstimateMinor : null,
      marginMinor: p ? p.netMarginMinor : null,
      cappedByShelf: p ? p.cappedByShelf : false,
      stock,
      approval: variant?.approval || 'not_approved',
      eligible: result.eligible,
      reasons: result.reasons,
      agreement: agreementView(variant?.agreement),
    },
    result,
  };
}

async function loadSubjects(tenantId, subProductIds) {
  const sps = await SubProduct.find({ _id: { $in: subProductIds }, tenant: tenantId })
    .select(SP_SELECT).populate('product', 'name').populate('sizes', SIZE_SELECT).lean();
  return new Map(sps.map((sp) => [String(sp._id), sp]));
}

async function stockFor(ctx, pairs) {
  return loadStockUnits({
    tenantId: ctx.tenant._id,
    warehouseId: ctx.shop.warehouse,
    subProductIds: [...new Set(pairs.map((p) => String(p.sp)))],
    sizeIds: [...new Set(pairs.map((p) => String(p.size)))],
  });
}

/** One row for a variantKey (validates the listing belongs to the tenant). */
async function rowForKey(ctx, key, { agreementOverride, variant: variantArg } = {}) {
  const { subProductId, sizeId, packQty } = parseVariantKey(key);
  const subjects = await loadSubjects(ctx.tenant._id, [subProductId]);
  const sp = subjects.get(subProductId);
  const size = sp?.sizes?.find((s) => s && String(s._id) === sizeId);
  if (!sp || !size) throw new PickupError(404, 'VARIANT_NOT_FOUND', 'Variant not found');
  const variant = variantArg !== undefined ? variantArg : await PickupVariant.findOne({
    tenant: ctx.tenant._id, shopId: String(ctx.shop._id), subProduct: subProductId, size: sizeId, packQty,
  }).lean();
  const stock = await stockFor(ctx, [{ sp: subProductId, size: sizeId }]);
  // A just-written variant carries timestamps newer than the context clock.
  if (variantArg !== undefined) ctx.now = new Date();
  return buildRow(ctx, { sp, size, packQty, variant, stockUnits: stock.get(`${subProductId}:${sizeId}`), agreementOverride });
}

/** Approved variants at a branch evaluated without vendor/branch gates. */
async function countApproved(ctx) {
  const variants = await PickupVariant.find({ tenant: ctx.tenant._id, shopId: String(ctx.shop._id), approval: 'approved' }).lean();
  if (!variants.length) return { approved: 0, eligible: 0 };
  const subjects = await loadSubjects(ctx.tenant._id, [...new Set(variants.map((v) => String(v.subProduct)))]);
  const stock = await stockFor(ctx, variants.map((v) => ({ sp: v.subProduct, size: v.size })));
  let eligible = 0;
  for (const v of variants) {
    const sp = subjects.get(String(v.subProduct));
    const size = sp?.sizes?.find((s) => s && String(s._id) === String(v.size));
    if (!sp || !size) continue;
    const r = evaluateVariant({
      ignoreGates: true, variant: v, config: ctx.config, now: ctx.now, quantity: 1,
      posPriceMinor: livePosPrice(ctx, sp, size, v.packQty),
      stockPacks: stockPacksFrom(stock.get(`${v.subProduct}:${v.size}`), v.packQty),
    });
    if (r.eligible) eligible += 1;
  }
  return { approved: variants.length, eligible };
}

async function openOrderCounts(tenantId, shopId) {
  const match = { tenant: new mongoose.Types.ObjectId(String(tenantId)) };
  if (shopId) match.shopId = String(shopId);
  const rows = await PickupReservation.aggregate([
    { $match: { ...match, state: { $in: [...UNPAID_OPEN, ...AWAITING_PAYMENT, ...PAID_OPEN] } } },
    { $group: { _id: { shopId: '$shopId', state: '$state' }, n: { $sum: 1 } } },
  ]);
  const by = new Map();
  for (const r of rows) {
    const c = by.get(r._id.shopId) || { unpaid: 0, awaitingPayment: 0, paid: 0 };
    if (UNPAID_OPEN.includes(r._id.state)) c.unpaid += r.n;
    else if (AWAITING_PAYMENT.includes(r._id.state)) c.awaitingPayment += r.n;
    else c.paid += r.n;
    by.set(r._id.shopId, c);
  }
  return by;
}

async function branchView(ctx, orders) {
  const counts = await countApproved(ctx);
  const checks = ctx.checks.map((c) => (c.key === 'eligible_variant'
    ? computeBranchChecks({ eligibleVariantCount: counts.eligible }).find((x) => x.key === 'eligible_variant')
    : c));
  const o = orders?.get(String(ctx.shop._id)) || { unpaid: 0, awaitingPayment: 0, paid: 0 };
  const b = ctx.branch;
  return {
    shopId: String(ctx.shop._id),
    name: ctx.shop.name,
    warehouseId: ctx.shop.warehouse ? String(ctx.shop.warehouse) : null,
    address: b?.address || null,
    addressVerifiedAt: b?.addressVerifiedAt || null,
    hours: b?.hours || [],
    instructions: b?.instructions || '',
    windowMinutes: b?.windowMinutes ?? 120,
    enabled: !!b?.enabled,
    state: branchState({ vendorEnabled: vendorGateOpen(ctx.tenant), branch: b, checks }),
    checks,
    counts,
    // "unpaid" for the overview = not yet paid (includes awaiting payment).
    openOrders: { unpaid: o.unpaid + o.awaitingPayment, paid: o.paid },
  };
}

// ── reads ────────────────────────────────────────────────────────────────────

async function getTenantOverview(tenantId) {
  const tenant = await loadTenant(tenantId);
  const [config, branches, orders] = await Promise.all([
    getConfig(),
    PickupBranch.find({ tenant: tenant._id }).lean(),
    openOrderCounts(tenant._id),
  ]);
  const byShop = new Map(branches.map((b) => [b.shopId, b]));
  const out = [];
  for (const shop of tenant.posSettings?.shops || []) {
    const branch = byShop.get(String(shop._id)) || null;
    const gate = await branchGate({ tenant, shop, branch });
    const pricelistRules = await loadPricelistRules(tenant, shop);
    out.push(await branchView({ tenant, shop, branch, config, now: new Date(), pricelistRules, ...gate }, orders));
  }
  return {
    vendor: {
      enabled: pickupEnabled(tenant),
      active: tenantActive(tenant),
      name: tenant.name,
      enabledBranchCount: out.filter((b) => b.state === 'on').length,
      branchCount: out.length,
    },
    branches: out,
  };
}

async function listVariants(tenantId, shopId, query = {}) {
  assertStringQuery(query);
  const ctx = await buildContext(tenantId, shopId);
  const eligibility = query.eligibility || 'all';
  if (!ELIGIBILITY_FILTERS.includes(eligibility)) throw new PickupError(400, 'VALIDATION_ERROR', `eligibility must be one of ${ELIGIBILITY_FILTERS.join(', ')}`);
  const q = typeof query.q === 'string' ? query.q.trim().toLowerCase().slice(0, 100) : '';
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(200, Math.max(1, Number.parseInt(query.limit, 10) || 50));

  const [sps, variants] = await Promise.all([
    SubProduct.find({ tenant: ctx.tenant._id, status: { $nin: ['archived'] } })
      .select(SP_SELECT).populate('product', 'name').populate('sizes', SIZE_SELECT).lean(),
    PickupVariant.find({ tenant: ctx.tenant._id, shopId: String(ctx.shop._id) }).lean(),
  ]);
  const vByKey = new Map(variants.map((v) => [variantKeyOf(v.subProduct, v.size, v.packQty), v]));
  const candidates = [];
  const seen = new Set();
  const spById = new Map(sps.map((sp) => [String(sp._id), sp]));
  for (const sp of sps) {
    for (const size of sp.sizes || []) {
      if (!size) continue;
      const key = variantKeyOf(sp._id, size._id, 1);
      seen.add(key);
      candidates.push({ sp, size, packQty: 1, variant: vByKey.get(key) || null });
    }
  }
  for (const [key, v] of vByKey) {
    if (seen.has(key)) continue;
    const sp = spById.get(String(v.subProduct)) || null;
    const size = sp?.sizes?.find((s) => s && String(s._id) === String(v.size)) || null;
    candidates.push({ sp, size, packQty: v.packQty, variant: v });
  }
  const filtered = q
    ? candidates.filter(({ sp }) => `${sp?.product?.name || ''} ${sp?.sku || ''}`.toLowerCase().includes(q))
    : candidates;
  const stock = await stockFor(ctx, filtered.map((c) => ({ sp: c.sp?._id || c.variant.subProduct, size: c.size?._id || c.variant.size })));
  const rows = filtered.map((c) => buildRow(ctx, {
    ...c, stockUnits: stock.get(`${c.sp?._id || c.variant.subProduct}:${c.size?._id || c.variant.size}`),
  }).row).filter((row) => {
    if (eligibility === 'eligible') return row.eligible;
    if (eligibility === 'ineligible') return !row.eligible;
    if (['not_approved', 'approved', 'paused'].includes(eligibility)) return row.approval === eligibility;
    return true;
  });
  rows.sort((a, b) => a.productName.localeCompare(b.productName) || a.sizeLabel.localeCompare(b.sizeLabel) || a.packQty - b.packQty);
  return { rows: rows.slice((page - 1) * limit, page * limit), total: rows.length, page, limit };
}

async function listAudit(tenantId, query = {}) {
  assertStringQuery(query);
  const tenant = await loadTenant(tenantId);
  const limit = Math.min(200, Math.max(1, Number.parseInt(query.limit, 10) || 50));
  const filter = { targetTenantId: tenant._id, action: /^PICKUP_/ };
  if (query.action) {
    if (!/^PICKUP_[A-Z_]+$/.test(query.action)) throw new PickupError(400, 'VALIDATION_ERROR', 'action must be a PICKUP_* action');
    filter.action = query.action;
  }
  if (query.shopId) {
    if (!OID.test(query.shopId)) throw new PickupError(400, 'VALIDATION_ERROR', 'Invalid shopId');
    filter['changes.after.scope.shopId'] = query.shopId.toLowerCase();
  }
  if (query.before) {
    const before = new Date(query.before);
    if (Number.isNaN(before.getTime())) throw new PickupError(400, 'VALIDATION_ERROR', 'before must be an ISO date');
    filter.timestamp = { $lt: before };
  }
  const docs = await AuditLog.find(filter).sort({ timestamp: -1, _id: -1 }).limit(limit + 1)
    .populate('actorUserId', 'firstName lastName email').lean();
  const page = docs.slice(0, limit);
  return {
    rows: page.map((d) => {
      const actor = d.actorUserId && typeof d.actorUserId === 'object' ? d.actorUserId : null;
      const name = actor ? [actor.firstName, actor.lastName].filter(Boolean).join(' ') || actor.email || '' : '';
      return {
        id: String(d._id),
        at: d.timestamp,
        action: d.action,
        actor: { id: actor ? String(actor._id) : (d.actorUserId ? String(d.actorUserId) : null), name, role: d.actorRole },
        shopId: d.changes?.after?.scope?.shopId ?? null,
        variantKey: d.changes?.after?.scope?.variantKey ?? null,
        reason: d.justification ?? null,
        before: d.changes?.before?.value ?? null,
        after: d.changes?.after?.value ?? null,
        result: d.result,
      };
    }),
    nextBefore: docs.length > limit ? page[page.length - 1].timestamp : null,
  };
}

// ── writes ───────────────────────────────────────────────────────────────────
// L5: every setting change and its AuditLog row commit in ONE transaction.

async function inTxn(fn) {
  const session = await mongoose.startSession();
  try { let out; await session.withTransaction(async () => { out = await fn(session); }); return out; }
  finally { await session.endSession(); }
}

async function updateConfig(req) {
  const reason = requireReason(req.body);
  const patch = validateConfigPatch(req.body);
  const before = await getConfig();
  await inTxn(async (session) => {
    await PickupConfig.findOneAndUpdate(
      { _id: 'global' },
      { $set: { ...patch, updatedBy: req.user._id } },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true, runValidators: true, session },
    );
    const { updatedAt, expiryLastRunAt, ...auditAfter } = { ...before, ...patch };
    await writeAudit(req, { action: 'PICKUP_CONFIG_UPDATE', before, after: auditAfter, reason }, session);
  });
  return getConfig();
}

async function setVendor(req, tenantId) {
  const reason = requireReason(req.body);
  if (typeof req.body.enabled !== 'boolean') throw new PickupError(400, 'VALIDATION_ERROR', 'enabled must be true or false');
  const tenant = await loadTenant(tenantId);
  const before = { enabled: pickupEnabled(tenant) };
  await inTxn(async (session) => {
    await Tenant.updateOne({ _id: tenant._id }, { $set: { 'pickup.enabled': req.body.enabled } }, { session });
    await writeAudit(req, {
      action: req.body.enabled ? 'PICKUP_VENDOR_ENABLE' : 'PICKUP_VENDOR_DISABLE',
      category: req.body.enabled ? 'activate' : 'suspend',
      tenantId: tenant._id, targetType: 'Tenant', targetId: tenant._id,
      before, after: { enabled: req.body.enabled }, reason,
    }, session);
  });
  return getTenantOverview(tenantId);
}

function validateBranchPatch(body) {
  const set = {};
  const str = (v, field, max) => {
    if (typeof v !== 'string' || v.length > max) throw new PickupError(400, 'VALIDATION_ERROR', `${field} must be text up to ${max} characters`);
    return v.trim();
  };
  if (body.address !== undefined) {
    const a = typeof body.address === 'string' ? { line1: body.address } : body.address;
    if (!a || typeof a !== 'object' || Array.isArray(a)) throw new PickupError(400, 'VALIDATION_ERROR', 'address must be an object');
    for (const k of ['line1', 'line2', 'city', 'state', 'landmark']) set[`address.${k}`] = a[k] === undefined || a[k] === null ? '' : str(a[k], `address.${k}`, 200);
  }
  if (body.hours !== undefined) {
    if (!Array.isArray(body.hours) || body.hours.length > 14) throw new PickupError(400, 'VALIDATION_ERROR', 'hours must be a list of {day, open, close}');
    const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/;
    set.hours = body.hours.map((h) => {
      if (!h || !Number.isInteger(h.day) || h.day < 0 || h.day > 6 || !hhmm.test(h.open) || !hhmm.test(h.close) || h.open >= h.close) {
        throw new PickupError(400, 'VALIDATION_ERROR', 'Each hours entry needs day 0–6 and open < close as HH:MM');
      }
      return { day: h.day, open: h.open, close: h.close };
    });
  }
  if (body.instructions !== undefined) set.instructions = str(body.instructions, 'instructions', 1000);
  if (body.windowMinutes !== undefined) {
    if (!Number.isSafeInteger(body.windowMinutes) || body.windowMinutes < 30 || body.windowMinutes > 1440) {
      throw new PickupError(400, 'VALIDATION_ERROR', 'windowMinutes must be a whole number from 30 to 1440');
    }
    set.windowMinutes = body.windowMinutes;
  }
  if (!Object.keys(set).length) throw new PickupError(400, 'VALIDATION_ERROR', 'Nothing to update');
  return set;
}

async function upsertBranch(ctx, update, session) {
  const filter = { tenant: ctx.tenant._id, shopId: String(ctx.shop._id) };
  const doc = { $set: { ...(update.$set || {}), warehouse: ctx.shop.warehouse || null } };
  try {
    return await PickupBranch.findOneAndUpdate(filter, doc, { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true, session }).lean();
  } catch (err) {
    if (err?.code !== 11000 || session) throw err; // in a txn: withTransaction retries the whole unit
    return PickupBranch.findOneAndUpdate(filter, doc, { returnDocument: 'after', runValidators: true }).lean();
  }
}

async function branchResponse(tenantId, shopId) {
  const ctx = await buildContext(tenantId, shopId);
  return branchView(ctx, await openOrderCounts(ctx.tenant._id, String(ctx.shop._id)));
}

const branchSnapshot = (b) => (b ? {
  enabled: !!b.enabled, address: b.address || null, addressVerifiedAt: b.addressVerifiedAt || null,
  hours: b.hours || [], instructions: b.instructions || '', windowMinutes: b.windowMinutes ?? 120,
} : null);

async function updateBranch(req, tenantId, shopId) {
  const reason = requireReason(req.body);
  const set = validateBranchPatch(req.body);
  const ctx = await buildContext(tenantId, shopId);
  const before = branchSnapshot(ctx.branch);
  const addressChanged = Object.keys(set).some((k) => k.startsWith('address.')
    && (ctx.branch?.address?.[k.slice(8)] || '') !== set[k]);
  if (addressChanged) { set.addressVerifiedAt = null; set.addressVerifiedBy = null; }
  await inTxn(async (session) => {
    const after = await upsertBranch(ctx, { $set: set }, session);
    const doc = after;
    await writeAudit(req, {
      action: 'PICKUP_BRANCH_UPDATE', tenantId: ctx.tenant._id, targetType: 'Tenant', targetId: ctx.tenant._id,
      shopId: String(ctx.shop._id), before, after: branchSnapshot(after), reason,
    }, session);
    return doc;
  });
  return branchResponse(tenantId, shopId);
}

async function verifyAddress(req, tenantId, shopId) {
  const reason = requireReason(req.body);
  const ctx = await buildContext(tenantId, shopId);
  const a = ctx.branch?.address;
  if (!a?.line1 || !a?.city || !a?.state) throw new PickupError(409, 'ADDRESS_MISSING', 'Save the pickup address (street, city, state) before verifying it.');
  const before = branchSnapshot(ctx.branch);
  await inTxn(async (session) => {
    const doc = await upsertBranch(ctx, { $set: { addressVerifiedAt: new Date(), addressVerifiedBy: req.user._id } }, session);
    const after = doc;
    await writeAudit(req, {
      action: 'PICKUP_BRANCH_ADDRESS_VERIFY', category: 'approve', tenantId: ctx.tenant._id, targetType: 'Tenant', targetId: ctx.tenant._id,
      shopId: String(ctx.shop._id), before, after: branchSnapshot(after), reason,
    }, session);
    return doc;
  });
  return branchResponse(tenantId, shopId);
}

async function enableBranch(req, tenantId, shopId) {
  const reason = requireReason(req.body);
  const ctx = await buildContext(tenantId, shopId);
  const view = await branchView(ctx);
  if (!view.checks.every((c) => c.ok)) {
    await writeAudit(req, {
      action: 'PICKUP_BRANCH_ENABLE', category: 'activate', tenantId: ctx.tenant._id, targetType: 'Tenant', targetId: ctx.tenant._id,
      shopId: String(ctx.shop._id), before: branchSnapshot(ctx.branch), after: { checks: view.checks }, reason,
      result: 'failure', errorMessage: 'BRANCH_CHECKS_FAILED',
    });
    throw new PickupError(409, 'BRANCH_CHECKS_FAILED', 'This branch cannot be enabled until every check passes.', { checks: view.checks });
  }
  const before = branchSnapshot(ctx.branch);
  await inTxn(async (session) => {
    const doc = await upsertBranch(ctx, { $set: { enabled: true, enabledAt: new Date(), enabledBy: req.user._id, disabledAt: null, disabledBy: null } }, session);
    const after = doc;
    await writeAudit(req, {
      action: 'PICKUP_BRANCH_ENABLE', category: 'activate', tenantId: ctx.tenant._id, targetType: 'Tenant', targetId: ctx.tenant._id,
      shopId: String(ctx.shop._id), before, after: branchSnapshot(after), reason,
    }, session);
    return doc;
  });
  return branchResponse(tenantId, shopId);
}

async function disableBranch(req, tenantId, shopId) {
  const reason = requireReason(req.body);
  const ctx = await buildContext(tenantId, shopId);
  const before = branchSnapshot(ctx.branch);
  await inTxn(async (session) => {
    const doc = await upsertBranch(ctx, { $set: { enabled: false, disabledAt: new Date(), disabledBy: req.user._id } }, session);
    const after = doc;
    await writeAudit(req, {
      action: 'PICKUP_BRANCH_DISABLE', category: 'suspend', tenantId: ctx.tenant._id, targetType: 'Tenant', targetId: ctx.tenant._id,
      shopId: String(ctx.shop._id), before, after: branchSnapshot(after), reason,
    }, session);
    return doc;
  });
  const counts = (await openOrderCounts(ctx.tenant._id, String(ctx.shop._id))).get(String(ctx.shop._id))
    || { unpaid: 0, awaitingPayment: 0, paid: 0 };
  return { unpaid: counts.unpaid, paid: counts.paid, awaitingPayment: counts.awaitingPayment, branch: await branchResponse(tenantId, shopId) };
}

async function upsertVariant(ctx, key, update, session) {
  const { subProductId, sizeId, packQty } = parseVariantKey(key);
  const filter = { tenant: ctx.tenant._id, shopId: String(ctx.shop._id), subProduct: subProductId, size: sizeId, packQty };
  try {
    return await PickupVariant.findOneAndUpdate(filter, update, { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true, session }).lean();
  } catch (err) {
    if (err?.code !== 11000 || session) throw err;
    return PickupVariant.findOneAndUpdate(filter, update, { returnDocument: 'after', runValidators: true }).lean();
  }
}

async function currentVariant(ctx, key) {
  const { subProductId, sizeId, packQty } = parseVariantKey(key);
  await rowForKey(ctx, key); // 404 unless the listing + size belong to this tenant
  return PickupVariant.findOne({ tenant: ctx.tenant._id, shopId: String(ctx.shop._id), subProduct: subProductId, size: sizeId, packQty }).lean();
}

async function setApproval(req, tenantId, shopId, key) {
  const reason = requireReason(req.body);
  const status = req.body.status;
  if (!['approved', 'paused', 'not_approved'].includes(status)) throw new PickupError(400, 'VALIDATION_ERROR', 'status must be approved, paused or not_approved');
  const ctx = await buildContext(tenantId, shopId);
  const existing = await currentVariant(ctx, key);
  if (status === 'approved') {
    let ok = false;
    try { ok = !!(existing?.agreement?.model && existing.agreement.vendorAcceptedAt && normaliseAgreement(existing.agreement)); } catch { ok = false; }
    if (!ok) throw new PickupError(409, 'PRICING_REQUIRED', 'Set pricing terms with the vendor\'s acceptance before approving this variant.');
  }
  const action = { approved: 'PICKUP_VARIANT_APPROVE', paused: 'PICKUP_VARIANT_PAUSE', not_approved: 'PICKUP_VARIANT_UNAPPROVE' }[status];
  const updated = await inTxn(async (session) => {
    const doc = await upsertVariant(ctx, key, { $set: { approval: status, approvalChangedAt: new Date(), approvalChangedBy: req.user._id } }, session);
    await writeAudit(req, {
      action, category: status === 'approved' ? 'approve' : 'suspend', tenantId: ctx.tenant._id, targetType: 'Tenant', targetId: ctx.tenant._id,
      shopId: String(ctx.shop._id), variantKey: key, before: { approval: existing?.approval || 'not_approved' }, after: { approval: status }, reason,
    }, session);
    return doc;
  });
  return (await rowForKey(ctx, key, { variant: updated })).row;
}

function parseAgreement(body) {
  try { return normaliseAgreement(body || {}); } catch (err) {
    if (err instanceof PickupPricingError) throw new PickupError(400, 'INVALID_PRICING', err.message, { field: err.field });
    throw err;
  }
}

async function setPricing(req, tenantId, shopId, key) {
  const reason = requireReason(req.body);
  const agreement = parseAgreement(req.body);
  const accepted = new Date(req.body.vendorAcceptedAt);
  if (!req.body.vendorAcceptedAt || Number.isNaN(accepted.getTime()) || accepted.getTime() > Date.now() + 5 * 60 * 1000) {
    throw new PickupError(400, 'VENDOR_ACCEPTANCE_REQUIRED', 'vendorAcceptedAt must be the date the vendor accepted these terms (not in the future).');
  }
  const ctx = await buildContext(tenantId, shopId);
  const existing = await currentVariant(ctx, key);
  const prev = existing?.agreement?.model ? existing.agreement : null;
  const next = {
    ...agreement,
    version: (existing?.agreement?.version || 0) + 1,
    vendorAcceptedAt: accepted,
    approvedBy: req.user._id,
    updatedAt: new Date(),
  };
  const update = { $set: { agreement: next } };
  if (prev) update.$push = { agreementHistory: prev };
  const updated = await inTxn(async (session) => {
    const doc = await upsertVariant(ctx, key, update, session);
    await writeAudit(req, {
      action: 'PICKUP_PRICING_UPDATE', tenantId: ctx.tenant._id, targetType: 'Tenant', targetId: ctx.tenant._id,
      shopId: String(ctx.shop._id), variantKey: key, before: agreementView(prev), after: agreementView(next), reason,
    }, session);
    return doc;
  });
  return (await rowForKey(ctx, key, { variant: updated })).row;
}

async function previewPricing(tenantId, shopId, key, body) {
  const agreement = parseAgreement(body);
  const ctx = await buildContext(tenantId, shopId);
  const { row, result } = await rowForKey(ctx, key, { agreementOverride: agreement });
  const p = result.pricing;
  return {
    pickupPriceMinor: p ? p.pickupPriceMinor : null,
    shelfPriceMinor: p ? p.shelfPriceMinor : (row.shelf ? row.shelf.priceMinor : null),
    vendorPayoutMinor: p ? p.vendorPayoutMinor : null,
    commissionMinor: p ? p.commissionMinor : null,
    feeEstimateMinor: p ? p.feeEstimateMinor : null,
    netMarginMinor: p ? p.netMarginMinor : null,
    minMarginMinor: ctx.config.minMarginMinor,
    cappedByShelf: p ? p.cappedByShelf : false,
    eligible: row.eligible,
    reasons: row.reasons,
  };
}

async function setShelf(req, tenantId, shopId, key) {
  const reason = requireReason(req.body);
  const { priceMinor, source, promoMinor, promoEndsAt } = req.body;
  if (!Number.isSafeInteger(priceMinor) || priceMinor <= 0) throw new PickupError(400, 'VALIDATION_ERROR', 'priceMinor must be a positive whole kobo amount');
  if (!PickupVariant.SHELF_SOURCES.includes(source)) throw new PickupError(400, 'VALIDATION_ERROR', `source must be one of ${PickupVariant.SHELF_SOURCES.join(', ')}`);
  let promo = null;
  let ends = null;
  if (promoMinor !== undefined && promoMinor !== null) {
    if (!Number.isSafeInteger(promoMinor) || promoMinor <= 0 || promoMinor >= priceMinor) throw new PickupError(400, 'VALIDATION_ERROR', 'promoMinor must be whole kobo, above 0 and below priceMinor');
    promo = promoMinor;
  }
  if (promoEndsAt !== undefined && promoEndsAt !== null) {
    ends = new Date(promoEndsAt);
    if (Number.isNaN(ends.getTime()) || ends.getTime() <= Date.now()) throw new PickupError(400, 'VALIDATION_ERROR', 'promoEndsAt must be a future date');
  }
  const ctx = await buildContext(tenantId, shopId);
  const existing = await currentVariant(ctx, key);
  const shelf = { priceMinor, source, verifiedAt: new Date(), verifiedBy: req.user._id, promoMinor: promo, promoEndsAt: ends };
  const updated = await inTxn(async (session) => {
    const doc = await upsertVariant(ctx, key, { $set: { shelf } }, session);
    await writeAudit(req, {
      action: 'PICKUP_SHELF_UPDATE', tenantId: ctx.tenant._id, targetType: 'Tenant', targetId: ctx.tenant._id,
      shopId: String(ctx.shop._id), variantKey: key, before: existing?.shelf || null, after: shelf, reason,
    }, session);
    return doc;
  });
  return (await rowForKey(ctx, key, { variant: updated })).row;
}

module.exports = {
  PickupError,
  buildContext,
  loadTenant,
  findShop,
  loadSubjects,
  stockFor,
  livePosPrice,
  pickupEnabled,
  tenantActive,
  vendorGateOpen,
  variantKeyOf,
  requireReason,
  parseVariantKey,
  getTenantOverview,
  listVariants,
  listAudit,
  updateConfig,
  setVendor,
  updateBranch,
  verifyAddress,
  enableBranch,
  disableBranch,
  setApproval,
  setPricing,
  previewPricing,
  setShelf,
  ELIGIBILITY_FILTERS,
};
