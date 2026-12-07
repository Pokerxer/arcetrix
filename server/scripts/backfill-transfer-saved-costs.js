#!/usr/bin/env node
// server/scripts/backfill-transfer-saved-costs.js
//
// One job, two parts (user approved both 2026-12-07; dry run by default):
//  B. Un-price transfer ARRIVALS whose transfer line was returned in full —
//     a return undoes the price change. Unsets unitCost/totalCost on those
//     `transfer_in` movements (InventoryMovement + WarehouseMovement).
//  A. Save the source cost on old transfer receipts that have none
//     (StockTransfer.profitReceipts), so the report stops recomputing them.
//     Cost per line = the sender's latest priced arrival (purchase or transfer,
//     fully returned transfers ignored) as of the receipt date; that layer is
//     saved as ACTUAL. With no priced arrival, the variant/listing cost price
//     is used and saved as ESTIMATED. Lines with neither are left alone.
//     Receipts that already have a saved cost are never touched. Old documents
//     without a receipts[] array cannot hold a snapshot and are only counted.
//
//   node scripts/backfill-transfer-saved-costs.js            # preview
//   node scripts/backfill-transfer-saved-costs.js --apply    # writes

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });
const mongoose = require('mongoose');

const APPLY = process.argv.includes('--apply');
const id = v => (v && v._id ? String(v._id) : v ? String(v) : '');
const positive = v => Number.isFinite(v) && v > 0;

async function main() {
  await mongoose.connect(process.env.MONGODB_URI);
  for (const m of ['Tenant', 'PurchaseOrder']) require(`../models/${m}`);
  const StockTransfer = require('../models/StockTransfer');
  const InventoryMovement = require('../models/InventoryMovement');
  const WarehouseMovement = require('../models/WarehouseMovement');
  const Warehouse = require('../models/Warehouse');
  const Size = require('../models/Size');
  const SubProduct = require('../models/SubProduct');
  const { dropReturnedArrivals, purchaseCostFilter } = require('../services/transferSourceCost');
  const names = new Map((await Warehouse.find({}).select('name code').lean()).map(w => [id(w._id), w.code || w.name]));

  const transfers = await StockTransfer.find({ status: { $in: ['completed', 'partially_received'] } })
    .select('+profitReceipts tenant transferNumber sourceWarehouse destinationWarehouse items receipts currency internalSale completedDate')
    .sort({ transferNumber: 1 }).lean();

  // ── B: fully returned arrivals that still carry a price ──
  const bRows = [];
  for (const t of transfers) {
    for (const item of t.items || []) {
      const arrived = item.receivedQty ?? item.transferredQty ?? 0;
      if (!(arrived > 0) || (item.returnedQty || 0) < arrived) continue;
      const scope = { tenant: t.tenant, warehouse: t.destinationWarehouse, subProduct: item.subProductId,
        size: item.sizeId || null, type: 'transfer_in', reference: `Transfer ${t.transferNumber}`, unitCost: { $gt: 0 } };
      const [inv, wh] = await Promise.all([
        InventoryMovement.find(scope).select('unitCost').lean(), WarehouseMovement.find(scope).select('unitCost').lean()]);
      if (inv.length || wh.length) bRows.push({ t, item, inv, wh });
    }
  }
  console.log(`B. Fully returned arrivals still priced: ${bRows.length} lines (${bRows.reduce((s, r) => s + r.inv.length + r.wh.length, 0)} records)`);
  for (const r of bRows) {
    console.log(`   ${r.t.transferNumber}  ${names.get(id(r.t.sourceWarehouse))} -> ${names.get(id(r.t.destinationWarehouse))}  ` +
      `${r.item.subProductName} returned ${r.item.returnedQty}/${r.item.receivedQty ?? r.item.transferredQty}  price ${r.inv[0]?.unitCost ?? r.wh[0]?.unitCost} -> cleared`);
  }
  if (APPLY) {
    for (const r of bRows) {
      if (r.inv.length) await InventoryMovement.updateMany({ _id: { $in: r.inv.map(m => m._id) } }, { $unset: { unitCost: 1, totalCost: 1 } });
      if (r.wh.length) await WarehouseMovement.updateMany({ _id: { $in: r.wh.map(m => m._id) } }, { $set: { unitCost: null } });
    }
  }

  // ── A: save source cost on receipts that have none ──
  const arrivalsCache = new Map();
  async function arrivals(tenant, warehouse, subProduct, size) {
    const key = `${id(warehouse)}:${id(subProduct)}:${id(size)}`;
    if (!arrivalsCache.has(key)) {
      const rows = await InventoryMovement.find({ tenant, warehouse, subProduct, size, ...purchaseCostFilter })
        .select('subProduct size createdAt unitCost type reference relatedPurchaseOrder')
        .populate({ path: 'relatedPurchaseOrder', match: { tenant }, select: 'currency' }).lean();
      const local = rows.filter(r => positive(r.unitCost) &&
        (r.relatedPurchaseOrder === undefined || (r.relatedPurchaseOrder && (!r.relatedPurchaseOrder.currency || r.relatedPurchaseOrder.currency === 'NGN'))));
      const kept = await dropReturnedArrivals(local, tenant, warehouse, {});
      kept.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt) || id(a._id).localeCompare(id(b._id)));
      arrivalsCache.set(key, kept);
    }
    return arrivalsCache.get(key);
  }
  const listCache = new Map();
  async function listCost(tenant, subProduct, size) {
    const key = `${id(subProduct)}:${id(size)}`;
    if (!listCache.has(key)) {
      const variant = size ? await Size.findOne({ _id: size, tenant, subproduct: subProduct }).select('costPrice').lean() : null;
      const listing = positive(variant?.costPrice) ? null : await SubProduct.findOne({ _id: subProduct, tenant }).select('costPrice').lean();
      listCache.set(key, positive(variant?.costPrice) ? variant.costPrice : listing?.costPrice);
    }
    return listCache.get(key);
  }

  const counts = { transfers: 0, receipts: 0, actual: 0, estimated: 0, noCost: 0, alreadySaved: 0, noReceiptsArray: 0, skippedForeign: 0, skippedPlainMove: 0 };
  const perWarehouse = new Map();
  for (const t of transfers) {
    if (t.internalSale === false) { counts.skippedPlainMove++; continue; }
    if (t.currency && t.currency !== 'NGN') { counts.skippedForeign++; continue; }
    const receipts = (t.receipts || []).filter(r => r.lines?.length);
    if (!receipts.length) { if (t.completedDate) counts.noReceiptsArray++; continue; }
    const saved = new Set((t.profitReceipts || []).map(p => id(p.receiptId)));
    const add = [];
    for (const receipt of receipts) {
      if (saved.has(id(receipt._id))) { counts.alreadySaved++; continue; }
      const lines = [];
      for (const line of receipt.lines) {
        const item = t.items[line.itemIndex];
        if (!item || (item.lineType && item.lineType !== 'product') || !(line.quantity > 0) || !item.sizeId) continue;
        const series = await arrivals(t.tenant, t.sourceWarehouse, item.subProductId, item.sizeId);
        const asOf = new Date(receipt.receivedAt).getTime();
        const hit = [...series].reverse().find(r => new Date(r.createdAt).getTime() <= asOf);
        if (hit) { lines.push({ itemIndex: line.itemIndex, layers: [{ quantity: line.quantity, unitCost: hit.unitCost }] }); counts.actual++; continue; }
        const fallback = await listCost(t.tenant, item.subProductId, item.sizeId);
        if (positive(fallback)) { lines.push({ itemIndex: line.itemIndex, layers: [{ quantity: line.quantity, unitCost: fallback, estimated: true }] }); counts.estimated++; continue; }
        counts.noCost++;
      }
      if (lines.length) add.push({ receiptId: receipt._id, lines });
    }
    if (!add.length) continue;
    counts.transfers++; counts.receipts += add.length;
    const w = names.get(id(t.sourceWarehouse));
    const pw = perWarehouse.get(w) || { transfers: 0, cost: 0 };
    pw.transfers++; pw.cost += add.flatMap(a => a.lines).flatMap(l => l.layers).reduce((s, l) => s + l.quantity * l.unitCost, 0);
    perWarehouse.set(w, pw);
    if (APPLY) {
      await StockTransfer.updateOne({ _id: t._id, 'profitReceipts.receiptId': { $nin: add.map(a => a.receiptId) } },
        { $push: { profitReceipts: { $each: add } } });
    }
  }
  console.log(`\nA. Source cost to save: ${counts.transfers} transfers, ${counts.receipts} receipts; ` +
    `lines actual ${counts.actual}, estimated (cost price) ${counts.estimated}, no cost found ${counts.noCost}`);
  console.log(`   already saved receipts left alone: ${counts.alreadySaved}; old documents without receipts (cannot save): ${counts.noReceiptsArray}; ` +
    `skipped foreign ${counts.skippedForeign}, plain moves ${counts.skippedPlainMove}`);
  for (const [w, v] of perWarehouse) console.log(`   sender ${w}: ${v.transfers} transfers, cost NGN ${v.cost.toLocaleString('en-NG', { maximumFractionDigits: 2 })}`);
  console.log(APPLY ? '\nAPPLIED.' : '\nDRY RUN — nothing written. Re-run with --apply only after approval.');
  await mongoose.disconnect();
}

main().catch(err => { console.error(err); process.exit(1); });
