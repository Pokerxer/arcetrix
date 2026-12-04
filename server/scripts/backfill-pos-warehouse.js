/**
 * Backfill `Order.posWarehouse` on POS sales rung before sales were stamped with
 * their location. Without it the per-location sales report (Shops & Locations →
 * Sales) cannot count the sale anywhere.
 *
 * Source of truth: the warehouse the sale's stock actually left from
 * (InventoryMovement.relatedOrder / reference). A sale is stamped only when ALL
 * its movements came from exactly ONE warehouse; no movements or several
 * warehouses = skipped and listed, never guessed. The till's current location is
 * deliberately NOT used: live data had a built-in Retail sale (DH2609130001)
 * whose stock left Cloud Bay Wyn City Enterprise Limited while Retail now points
 * at Wyn City.
 *
 * `posWarehouse` is `immutable` in the Mongoose schema, so this writes through
 * the raw collection, and only where the field is still null/missing — it never
 * overwrites a stamped sale, so re-running is safe. Totals, stock and payments
 * are not touched.
 *
 * Usage (from server/):
 *   node scripts/backfill-pos-warehouse.js --tenant <tenantId>          # dry run
 *   node scripts/backfill-pos-warehouse.js --tenant <tenantId> --apply  # write
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const mongoose = require('mongoose');

function arg(name) {
  const i = process.argv.indexOf(name);
  return i === -1 ? undefined : process.argv[i + 1];
}

async function main() {
  const tenantId = arg('--tenant');
  const apply = process.argv.includes('--apply');
  if (!tenantId || !/^[a-f\d]{24}$/i.test(tenantId)) throw new Error('Pass --tenant <24-hex tenant id>.');
  const tenant = new mongoose.Types.ObjectId(tenantId);

  await mongoose.connect(process.env.MONGODB_URI || process.env.MONGO_URI);
  const db = mongoose.connection.db;
  const warehouses = await db.collection('warehouses').find({ tenant }, { projection: { name: 1 } }).toArray();
  const nameOf = id => warehouses.find(w => String(w._id) === String(id))?.name || `unknown ${id}`;

  const orders = await db.collection('orders')
    .find({ tenant, source: 'pos', posWarehouse: null })
    .project({ orderNumber: 1, createdAt: 1, totalAmount: 1 })
    .sort({ createdAt: 1 })
    .toArray();

  let stamped = 0;
  const skipped = [];
  for (const order of orders) {
    const sources = await db.collection('inventorymovements').distinct('warehouse', {
      tenant,
      $or: [{ relatedOrder: order._id }, { reference: String(order._id) }, { reference: order.orderNumber }],
    });
    const known = sources.filter(Boolean).filter(id => warehouses.some(w => String(w._id) === String(id)));
    if (known.length !== 1 || sources.length !== 1) {
      skipped.push(`${order.orderNumber}: stock left ${sources.length ? sources.map(nameOf).join(' + ') : 'no recorded warehouse'}`);
      continue;
    }
    const target = known[0];
    console.log(`${apply ? 'STAMP' : 'would stamp'} ${order.orderNumber} (${order.createdAt?.toISOString().slice(0, 10)}, ${order.totalAmount}) -> ${nameOf(target)}`);
    if (apply) {
      const res = await db.collection('orders').updateOne(
        { _id: order._id, tenant, posWarehouse: null },
        { $set: { posWarehouse: target } }
      );
      stamped += res.modifiedCount;
    }
  }

  skipped.forEach(line => console.log(`skipped ${line}`));
  console.log(`${orders.length} unstamped POS sale(s); ${apply ? `stamped ${stamped}` : 'dry run, nothing written'}; skipped ${skipped.length}.`);
  await mongoose.disconnect();
}

main().catch(async err => {
  console.error(err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
