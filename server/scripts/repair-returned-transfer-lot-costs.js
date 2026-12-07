#!/usr/bin/env node
// scripts/repair-returned-transfer-lot-costs.js
//
// One-off repair (2026-12-07). Before batch.service's removedUnitCost fix, a
// returned transfer left its price blended into the receiving warehouse's lot
// (e.g. WH-002 Sunblessed Vinho Branco: PO-000001 @ ₦6,000 showed ₦6,043.24
// after TRF-2026-000016's 12 bottles came in and went back). User decision: a
// returned transfer must not hold its cost.
//
// Each lot touched by a returned transfer line is judged by the first rule
// that proves its correct cost; anything unproven is listed, never changed.
//   1. PO rule — the lot was filled by one purchase order plus the returned
//      transfer (initialQuantity === PO units + returned units): reset to the
//      PO receipt cost. (Applied 2026-12-07: 16 WH-002 lots.)
//   2. Untouched / emptied rules — a lot first created after the return never
//      held the returned units. Otherwise: the returned transfer created the lot and its return
//      took it back to 0, and every later arrival was priced: merging into an
//      empty lot takes the incoming price outright, so the current cost already
//      excludes the returned transfer. Verified, no write.
//   3. Unblend rule — the lot is the line's only lot at the warehouse, tracks
//      stock exactly and has received nothing since the return: take the
//      returned units back out at their landed cost (what stockTransferReturn
//      now does). Rules 2 and 3 live in services/returnedLotCost.helpers.js.
//
// Usage:
//   node scripts/repair-returned-transfer-lot-costs.js            # dry run
//   node scripts/repair-returned-transfer-lot-costs.js --apply    # write
require('dotenv').config({ quiet: true });
const mongoose = require('mongoose');
const { computeTransferMoney } = require('../services/stockTransfer.money');
const { createdAfterReturn, emptiedByReturn, unblendAtReturn } =require('../services/returnedLotCost.helpers');

const APPLY = process.argv.includes('--apply');

// Unblending is not idempotent (it reads the lot's current cost), so every
// applied unblend is recorded here and never applied twice.
const APPLIED_UNBLENDS = {
  // 2026-12-07, user-approved: WH-002 SKU-J8TAVB-75CL-Y62IQ4Z-20260823-001 (TRF-2026-000016).
  '6a8b12204a35084037a2e39c': { from: 6378.22, to: 6209.08 },
};
const id = v => (v && v._id ? String(v._id) : v ? String(v) : '');
const round2 = n => Math.round(n * 100) / 100;

async function main() {
  await mongoose.connect(process.env.MONGODB_URI || process.env.MONGO_URI);
  const StockTransfer = require('../models/StockTransfer');
  const WarehouseBatch = require('../models/WarehouseBatch');
  const WarehouseStock = require('../models/WarehouseStock');
  const WarehouseMovement = require('../models/WarehouseMovement');
  const InventoryMovement = require('../models/InventoryMovement');

  const transfers = await StockTransfer.find({ 'items.returnedQty': { $gt: 0 } })
    .select('tenant transferNumber destinationWarehouse deliveryCharge items receipts returns')
    .lean();

  // Returned units per destination line (a line may be returned on several transfers).
  const lines = new Map();
  for (const t of transfers) {
    const money = computeTransferMoney(t.items, t.deliveryCharge).lines;
    (t.items || []).forEach((item, i) => {
      if (!(item.returnedQty > 0) || !item.subProductId || !item.sizeId) return;
      const key = [id(t.tenant), id(t.destinationWarehouse), id(item.subProductId), id(item.sizeId)].join('|');
      const line = lines.get(key) || { returned: 0, transfers: [], legs: [] };
      line.returned += item.returnedQty;
      line.transfers.push(t.transferNumber);
      const at = entries => entries
        .filter(e => (e.lines || []).some(l => l.itemIndex === i))
        .map(e => new Date(e.receivedAt || e.returnedAt).getTime());
      line.legs.push({
        number: t.transferNumber, receivedQty: item.receivedQty, returnedQty: item.returnedQty,
        arrivedAt: Math.min(...at(t.receipts || [])), returnedAt: Math.max(...at(t.returns || [])),
        landedCost: money[i]?.effectiveUnitCost,
      });
      lines.set(key, line);
    });
  }

  const fixes = [];
  const verified = [];
  const review = [];
  for (const [key, line] of lines) {
    const [tenant, warehouse, subProduct, size] = key.split('|');
    const lots = await WarehouseBatch.find({ tenant, warehouse, subProduct, size })
      .select('batchNumber quantity initialQuantity unitCost poNumber createdAt').lean();
    let context = null;
    const loadContext = async () => {
      if (context) return context;
      const leg = line.legs[0];
      const own = new Set([`Transfer ${leg.number}`, `Return of transfer ${leg.number}`]);
      const [movements, stock, returnMove] = await Promise.all([
        InventoryMovement.find({ tenant, warehouse, subProduct, size, status: { $nin: ['pending', 'cancelled', 'rejected'] } })
          .select('type quantity unitCost reference createdAt').lean(),
        WarehouseStock.findOne({ tenant, warehouse, subProduct, size }).select('currentQuantity').lean(),
        WarehouseMovement.findOne({ tenant, warehouse, subProduct, size, type: 'transfer_out', reference: `Return of transfer ${leg.number}` })
          .sort({ createdAt: -1 }).select('balanceAfter').lean(),
      ]);
      context = {
        leg,
        movements: movements.map(m => ({ ...m, ownTransfer: own.has(m.reference) })),
        stockQty: stock?.currentQuantity,
        balanceAfterReturn: returnMove?.balanceAfter,
      };
      return context;
    };

    for (const lot of lots) {
      const label = { lot: lot.batchNumber, warehouse, subProduct, size, transfers: line.transfers.join(','), onHand: lot.quantity };
      const reasons = [];

      // 1. PO rule.
      if (lot.poNumber) {
        const receipts = await InventoryMovement.find({
          tenant, warehouse, subProduct, size, type: 'received', reference: lot.poNumber,
          unitCost: { $gt: 0 }, status: { $nin: ['pending', 'cancelled', 'rejected'] },
        }).select('quantity unitCost').lean();
        const poUnits = receipts.reduce((sum, r) => sum + Math.abs(r.quantity || 0), 0);
        if (!poUnits) reasons.push(`no priced receipt for ${lot.poNumber}`);
        else if (lot.initialQuantity !== poUnits + line.returned) {
          reasons.push(`lot took in ${lot.initialQuantity}, PO ${poUnits} + returned ${line.returned}`);
        } else {
          const poCost = round2(receipts.reduce((sum, r) => sum + Math.abs(r.quantity) * r.unitCost, 0) / poUnits);
          if (Math.abs(poCost - (lot.unitCost || 0)) >= 0.005) {
            fixes.push({ _id: lot._id, ...label, rule: `PO ${lot.poNumber}`, from: lot.unitCost, to: poCost });
          }
          continue;
        }
      } else reasons.push('no purchase order');

      if (line.legs.length !== 1) {
        review.push({ ...label, why: `${reasons.join('; ')}; returned on ${line.legs.length} transfers` });
        continue;
      }
      const ctx = await loadContext();
      const { leg } = ctx;

      // 2a. Lot first created after the return: never held those units.
      if (createdAfterReturn({ lot, returnedAt: leg.returnedAt })) {
        verified.push({ ...label, cost: lot.unitCost, why: 'lot created after the return' });
        continue;
      }

      // 2b. Emptied rule.
      const emptied = emptiedByReturn({
        lot, arrivedAt: leg.arrivedAt, returnedAt: leg.returnedAt,
        receivedQty: leg.receivedQty, returnedQty: leg.returnedQty,
        otherLotsCreatedAt: lots.filter(other => String(other._id) !== String(lot._id)).map(other => other.createdAt),
        movements: ctx.movements,
      });
      if (emptied.ok) { verified.push({ ...label, cost: lot.unitCost, why: 'return emptied the lot' }); continue; }
      reasons.push(emptied.why);

      // 3. Unblend rule.
      const applied = APPLIED_UNBLENDS[String(lot._id)];
      if (applied) {
        if (Math.abs((lot.unitCost || 0) - applied.to) < 0.005) {
          verified.push({ ...label, cost: lot.unitCost, why: `unblend applied (₦${applied.from} → ₦${applied.to})` });
        } else review.push({ ...label, why: `unblend applied earlier but cost is now ₦${lot.unitCost}` });
        continue;
      }
      const unblend = unblendAtReturn({
        lot, lotsAtWarehouse: lots.length, stockQty: ctx.stockQty,
        balanceAfterReturn: ctx.balanceAfterReturn, returnedAt: leg.returnedAt,
        returnedQty: leg.returnedQty, arrivalUnitCost: leg.landedCost, movements: ctx.movements,
      });
      if (unblend.ok) {
        fixes.push({
          _id: lot._id, ...label, from: lot.unitCost, to: unblend.to,
          rule: `unblend ${leg.returnedQty} @ ₦${leg.landedCost} from ${ctx.balanceAfterReturn + leg.returnedQty} units`,
        });
        continue;
      }
      reasons.push(unblend.why);
      review.push({ ...label, why: reasons.join('; ') });
    }
  }

  console.log(`${APPLY ? 'APPLY' : 'DRY RUN'} — returned transfer lines: ${lines.size}`);
  console.log(`Lots to reprice: ${fixes.length}`);
  let valueChange = 0;
  for (const f of fixes) {
    valueChange += (f.to - f.from) * f.onHand;
    console.log(`  ${f.lot}  wh ${f.warehouse.slice(-6)}  on hand ${f.onHand}  ₦${f.from} → ₦${f.to}  ` +
      `value ${round2((f.to - f.from) * f.onHand)}  [${f.rule}] (${f.transfers})`);
  }
  console.log(`Stock value change: ₦${round2(valueChange).toLocaleString()}`);
  console.log(`Verified, cost already excludes the returned transfer (no write): ${verified.length}`);
  for (const v of verified) console.log(`  ${v.lot}  wh ${v.warehouse.slice(-6)}  on hand ${v.onHand}  ₦${v.cost}  [${v.why}] (${v.transfers})`);
  console.log(`Needs review (not changed): ${review.length}`);
  for (const r of review) console.log(`  ${r.lot}  wh ${r.warehouse.slice(-6)}  ${r.why}  (${r.transfers})`);

  if (APPLY && fixes.length) {
    const res = await WarehouseBatch.bulkWrite(fixes.map(f => ({
      updateOne: { filter: { _id: f._id, unitCost: f.from }, update: { $set: { unitCost: f.to } } },
    })));
    console.log(`Updated ${res.modifiedCount} of ${fixes.length} lots.`);
  }
  await mongoose.disconnect();
}

main().catch(async err => {
  console.error(err);
  await mongoose.disconnect();
  process.exit(1);
});
