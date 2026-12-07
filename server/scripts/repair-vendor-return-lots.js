#!/usr/bin/env node
// scripts/repair-vendor-return-lots.js
//
// One-off repair (2026-12-07). Before vendorReturn.stock.js depleted lots, a
// confirmed vendor return took units out of WarehouseStock but left them in
// WarehouseBatch, so lot quantity drifted above stock by the returned units
// (audit 2026-12-07: all 7 lines of RET-2026-00001..00003, no blended costs).
//
// Rule — the same plan the live code now uses (planLotDepletion): the returned
// PO's own lots first, then FEFO over the rest, quarantined lots never. Only
// returns with stockAdjusted=true and no recorded batchAllocations are touched,
// and a line never takes more than the lots' excess over stock, so lots can
// never drop below WarehouseStock. A PO-lot cost is unblended only where units
// remain in it (unblendedUnitCost). The allocations are stored on the return
// so a later cancellation restores them exactly.
//
// Usage:
//   node scripts/repair-vendor-return-lots.js            # dry run (default)
//   node scripts/repair-vendor-return-lots.js --apply    # write
require('dotenv').config({ quiet: true });
const mongoose = require('mongoose');
const { planLotDepletion, poLineFacts, returnLines } = require('../services/vendorReturn.stock');
const { unblendedUnitCost } = require('../services/batch.service');

const APPLY = process.argv.includes('--apply');
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

async function main() {
  await mongoose.connect(process.env.MONGODB_URI || process.env.MONGO_URI);
  const VendorReturn = require('../models/VendorReturn');
  const PurchaseOrder = require('../models/PurchaseOrder');
  const WarehouseBatch = require('../models/WarehouseBatch');
  const WarehouseStock = require('../models/WarehouseStock');

  const returns = await VendorReturn.find({
    stockAdjusted: true, warehouse: { $ne: null },
    $or: [{ batchAllocations: { $exists: false } }, { batchAllocations: { $size: 0 } }],
  });
  console.log(`${APPLY ? 'APPLY' : 'DRY RUN'} — ${returns.length} confirmed vendor return(s) without lot allocations\n`);

  let changed = 0;
  for (const vr of returns) {
    const po = vr.purchaseOrder
      ? await PurchaseOrder.findOne({ _id: vr.purchaseOrder, tenant: vr.tenant }).select('poNumber items partialReceipts').lean()
      : null;
    const allocationsForReturn = [];
    for (const line of returnLines(vr.items)) {
      const stockQ = { tenant: vr.tenant, warehouse: vr.warehouse, subProduct: line.subProductId };
      if (line.sizeId) stockQ.size = line.sizeId;
      const stock = await WarehouseStock.findOne(stockQ).lean();
      const size = line.sizeId || (stock && stock.size);
      if (!size) { console.log(`  ${vr.returnNumber} ${line.subProductName}: no size — skipped`); continue; }
      const lots = await WarehouseBatch.find({ tenant: vr.tenant, warehouse: vr.warehouse, subProduct: line.subProductId, size }).lean();
      const lotSum = lots.filter((l) => !l.quarantined).reduce((s, l) => s + (l.quantity || 0), 0);
      const onHand = stock ? stock.currentQuantity || 0 : 0;
      const take = Math.min(line.quantity, Math.max(0, lotSum - onHand));
      const label = `${vr.returnNumber} ${po ? po.poNumber : '-'} ${line.subProductName} (returned ${line.quantity}; stock ${onHand}, lots ${lotSum})`;
      if (take <= 0) { console.log(`  ${label}: lots already match stock — nothing to do`); continue; }

      const facts = poLineFacts(po, line, vr.items);
      const { allocations } = planLotDepletion(lots, take, { poId: po && po._id, poNumber: po && po.poNumber, batchNumbers: facts.batchNumbers });
      const byId = new Map(lots.map((l) => [String(l._id), l]));
      for (const a of allocations) {
        const lot = byId.get(String(a.batch));
        const before = Number(lot.unitCost) || 0;
        const after = a.fromPO && facts.unitCost > 0 ? unblendedUnitCost(lot.quantity, before, a.quantity, facts.unitCost) : before;
        const costChange = round2(after) !== round2(before);
        console.log(`  ${label}: lot ${lot.batchNumber} [${lot.poNumber || 'no PO'}${a.fromPO ? ', returned PO' : ', FEFO fallback'}] qty ${lot.quantity} → ${lot.quantity - a.quantity}` +
          (costChange ? `, cost ${before} → ${after}` : `, cost ${before} unchanged`));
        if (APPLY) {
          const update = { $inc: { quantity: -a.quantity } };
          if (costChange) update.$set = { unitCost: after };
          const res = await WarehouseBatch.updateOne({ _id: lot._id, tenant: vr.tenant, warehouse: vr.warehouse, quantity: lot.quantity, unitCost: lot.unitCost }, update);
          if (res.modifiedCount !== 1) { console.log('    ! lot changed since read — skipped'); continue; }
        }
        allocationsForReturn.push({
          subProductId: line.subProductId, sizeId: size, batch: lot._id, batchNumber: lot.batchNumber,
          quantity: a.quantity, removedUnitCost: a.fromPO ? facts.unitCost : 0,
          unitCostBefore: before, unitCostAfter: costChange ? after : before, quantityAfter: lot.quantity - a.quantity,
        });
        changed += 1;
      }
    }
    if (APPLY && allocationsForReturn.length) {
      await VendorReturn.updateOne({ _id: vr._id, tenant: vr.tenant }, { $set: { batchAllocations: allocationsForReturn } });
    }
  }
  console.log(`\n${changed} lot change(s) ${APPLY ? 'applied' : 'planned (re-run with --apply to write)'}`);
  await mongoose.disconnect();
}

main().catch(async (err) => { console.error(err); await mongoose.disconnect(); process.exit(1); });
