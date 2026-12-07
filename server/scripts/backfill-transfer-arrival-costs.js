#!/usr/bin/env node
// server/scripts/backfill-transfer-arrival-costs.js
//
// One job: price past transfer ARRIVALS at the receiving warehouse with what
// the receiver paid — the transfer line's landed unit cost
//   (price after discount + tax + delivery share) / quantity
// (stockTransfer.money.js effectiveUnitCost; tax INCLUDED, user decision
// 2026-12-07). New receipts already do this (stockTransferReceive.js).
//
// Touches only `transfer_in` movements (InventoryMovement + WarehouseMovement)
// whose reference is "Transfer <number>" and that have no unit cost yet.
// Skips: non-NGN transfers, plain moves (internalSale === false), and lines
// where one transfer holds the same product+size twice (ambiguous match).
// Also REPORTS (never edits) zero-cost batches at the receiving warehouse.
//
// Dry run by default. Writes only with --apply.
//   node scripts/backfill-transfer-arrival-costs.js            # preview
//   node scripts/backfill-transfer-arrival-costs.js --csv out.csv
//   node scripts/backfill-transfer-arrival-costs.js --apply    # needs approval

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });
const fs = require('fs');
const mongoose = require('mongoose');

const APPLY = process.argv.includes('--apply');
const csvAt = process.argv.indexOf('--csv');
const CSV = csvAt > -1 ? process.argv[csvAt + 1] : null;

const id = v => (v && v._id ? String(v._id) : v ? String(v) : '');
const missing = { $or: [{ unitCost: { $exists: false } }, { unitCost: null }, { unitCost: 0 }] };

async function main() {
  await mongoose.connect(process.env.MONGODB_URI);
  for (const m of ['Tenant', 'Warehouse', 'SubProduct', 'Size']) require(`../models/${m}`);
  const StockTransfer = require('../models/StockTransfer');
  const InventoryMovement = require('../models/InventoryMovement');
  const WarehouseMovement = require('../models/WarehouseMovement');
  const WarehouseBatch = require('../models/WarehouseBatch');
  const Warehouse = require('../models/Warehouse');
  const { computeTransferMoney } = require('../services/stockTransfer.money');

  const names = new Map((await Warehouse.find({}).select('name').lean()).map(w => [id(w._id), w.name]));
  const transfers = await StockTransfer.find({
    status: { $in: ['completed', 'partially_received'] },
  }).select('tenant transferNumber sourceWarehouse destinationWarehouse items deliveryCharge currency internalSale')
    .sort({ transferNumber: 1 }).lean();

  const rows = [];
  const skipped = { foreign: 0, plainMove: 0, ambiguous: 0, noPrice: 0 };
  for (const t of transfers) {
    if (t.currency && t.currency !== 'NGN') { skipped.foreign++; continue; }
    if (t.internalSale === false) { skipped.plainMove++; continue; }
    const money = computeTransferMoney(t.items || [], t.deliveryCharge).lines;
    const seen = new Map();
    (t.items || []).forEach((item, i) => {
      const k = `${id(item.subProductId)}:${id(item.sizeId)}`;
      seen.set(k, (seen.get(k) || 0) + 1);
    });
    for (const [i, item] of (t.items || []).entries()) {
      if (item.lineType && item.lineType !== 'product') continue;
      if (seen.get(`${id(item.subProductId)}:${id(item.sizeId)}`) > 1) { skipped.ambiguous++; continue; }
      const unitCost = money[i]?.effectiveUnitCost;
      if (!(unitCost > 0)) { skipped.noPrice++; continue; }
      const scope = {
        tenant: t.tenant, warehouse: t.destinationWarehouse, subProduct: item.subProductId,
        size: item.sizeId || null, type: 'transfer_in', reference: `Transfer ${t.transferNumber}`,
      };
      const [inv, wh, zeroBatches] = await Promise.all([
        InventoryMovement.find({ ...scope, ...missing }).select('quantity').lean(),
        WarehouseMovement.find({ ...scope, ...missing }).select('quantity').lean(),
        item.sizeId ? WarehouseBatch.countDocuments({ tenant: t.tenant, warehouse: t.destinationWarehouse,
          subProduct: item.subProductId, size: item.sizeId, unitCost: { $lte: 0 }, quantity: { $gt: 0 } }) : 0,
      ]);
      if (!inv.length && !wh.length && !zeroBatches) continue;
      rows.push({
        transfer: t.transferNumber, from: names.get(id(t.sourceWarehouse)) || id(t.sourceWarehouse),
        to: names.get(id(t.destinationWarehouse)) || id(t.destinationWarehouse),
        item: `${item.subProductName || 'Product'}${item.sizeName ? ` (${item.sizeName})` : ''}`,
        price: item.costPrice, taxRate: item.taxRate || 0, unitCost,
        invIds: inv.map(m => m._id), whIds: wh.map(m => m._id),
        qty: inv.reduce((s, m) => s + (m.quantity || 0), 0), zeroBatches,
      });
    }
  }

  const invCount = rows.reduce((s, r) => s + r.invIds.length, 0);
  const whCount = rows.reduce((s, r) => s + r.whIds.length, 0);
  const value = rows.reduce((s, r) => s + r.unitCost * r.qty, 0);
  console.log(`Transfers scanned: ${transfers.length}  | lines to price: ${rows.filter(r => r.invIds.length || r.whIds.length).length}`);
  console.log(`Records to update: ${invCount} product-ledger + ${whCount} warehouse-ledger arrivals`);
  console.log(`Stock value being priced: NGN ${value.toLocaleString('en-NG', { maximumFractionDigits: 2 })}`);
  console.log(`Skipped lines/transfers: ${JSON.stringify(skipped)}`);
  console.log(`Lines whose receiver still holds zero-cost batches (report only): ${rows.filter(r => r.zeroBatches).length}`);
  console.log('');
  for (const r of rows) {
    console.log(`${r.transfer}  ${r.from} -> ${r.to}  ${r.item}  price ${r.price} + ${r.taxRate}% tax => cost ${r.unitCost}  ` +
      `qty ${r.qty}  arrivals ${r.invIds.length}/${r.whIds.length}${r.zeroBatches ? `  zero-cost batches ${r.zeroBatches}` : ''}`);
  }
  if (CSV) {
    const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    fs.writeFileSync(CSV, ['transfer,from,to,item,price,taxRate,unitCost,qty,productLedger,warehouseLedger,zeroCostBatches',
      ...rows.map(r => [r.transfer, r.from, r.to, r.item, r.price, r.taxRate, r.unitCost, r.qty,
        r.invIds.length, r.whIds.length, r.zeroBatches].map(esc).join(','))].join('\n'));
    console.log(`\nCSV written: ${CSV}`);
  }

  if (APPLY) {
    let done = 0;
    for (const r of rows) {
      if (r.invIds.length) {
        for (const _id of r.invIds) {
          const m = await InventoryMovement.findOne({ _id, ...missing }).select('quantity').lean();
          if (!m) continue;
          await InventoryMovement.updateOne({ _id, ...missing }, { $set: {
            unitCost: r.unitCost, totalCost: Math.round(r.unitCost * (m.quantity || 0) * 100) / 100 } });
          done++;
        }
      }
      if (r.whIds.length) {
        const res = await WarehouseMovement.updateMany({ _id: { $in: r.whIds }, ...missing }, { $set: { unitCost: r.unitCost } });
        done += res.modifiedCount || 0;
      }
    }
    console.log(`\nAPPLIED: ${done} records updated.`);
  } else {
    console.log('\nDRY RUN — nothing written. Re-run with --apply only after approval.');
  }
  await mongoose.disconnect();
}

main().catch(err => { console.error(err); process.exit(1); });
