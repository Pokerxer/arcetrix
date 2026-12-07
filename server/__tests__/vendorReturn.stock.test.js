// server/__tests__/vendorReturn.stock.test.js
//
// Pins the inventory side of a vendor return / purchase refund: confirming a
// return deducts the returned goods from the return's warehouse (a `return_out`
// movement + InventoryMovement mirror + recalc), cancelling restores them (a
// `returned` movement). Both directions are idempotent via VendorReturn.stockAdjusted.
// Deps injected → no MongoDB.
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  applyVendorReturnStock,
  reverseVendorReturnStock,
} = require('../services/vendorReturn.stock');

function makeEnv({ lots = {}, log = true, batches = [], po = null } = {}) {
  const calls = { saves: [], movements: [], ledger: [], recalcs: [], batchUpdates: [] };
  const matchLot = (b, q) => Object.entries(q).every(([k, v]) => {
    if (v && typeof v === 'object' && '$gt' in v) return (b[k] || 0) > v.$gt;
    if (v && typeof v === 'object' && '$gte' in v) return (b[k] || 0) >= v.$gte;
    if (v && typeof v === 'object' && '$ne' in v) return b[k] !== v.$ne;
    return String(b[k]) === String(v);
  });
  const FakeWarehouseBatch = {
    find: (q) => ({ lean: async () => batches.filter((b) => matchLot(b, q)).map((b) => ({ ...b })) }),
    findOne: async (q) => {
      const b = batches.find((x) => matchLot(x, q));
      return b ? { ...b } : null;
    },
    updateOne: async (q, update) => {
      calls.batchUpdates.push({ q, update });
      const b = batches.find((x) => matchLot(x, q));
      if (!b) return { modifiedCount: 0 };
      for (const [k, v] of Object.entries(update.$inc || {})) b[k] = (b[k] || 0) + v;
      Object.assign(b, update.$set || {});
      return { modifiedCount: 1 };
    },
  };
  const FakePurchaseOrder = {
    findOne: (q) => ({ select: () => ({ lean: async () => (po && String(po._id) === String(q._id) ? po : null) }) }),
  };
  class FakeWarehouseStock {
    constructor(init) {
      Object.assign(this, { currentQuantity: 0 }, init);
    }
    async save() {
      calls.saves.push({ ...this });
      return this;
    }
    static async findOne(q) {
      const lot = lots[String(q.warehouse)] || lots['__any__'];
      if (!lot) return null;
      return new this({
        tenant: q.tenant,
        warehouse: q.warehouse,
        subProduct: q.subProduct,
        size: q.size || 'sz1',
        currentQuantity: lot.currentQuantity ?? 0,
        ...(lot.extra || {}),
      });
    }
  }
  const deps = {
    WarehouseStock: FakeWarehouseStock,
    WarehouseMovement: { create: async (...d) => calls.movements.push(...d.flat()) },
    InventoryMovement: { create: async (...d) => calls.ledger.push(...d.flat()) },
    recalcSubProductStock: async (id) => calls.recalcs.push(String(id)),
    WarehouseBatch: FakeWarehouseBatch,
    PurchaseOrder: FakePurchaseOrder,
  };
  return { deps, calls, batches };
}

function vendorReturn(overrides = {}) {
  return {
    _id: 'vr1',
    tenant: 't1',
    returnNumber: 'RET-2026-00001',
    warehouse: 'wh1',
    purchaseOrder: 'po1',
    vendor: 'v1',
    vendorName: 'Vendor One',
    stockAdjusted: false,
    items: [
      {
        subProductId: 'sp1',
        subProductName: 'A',
        sizeId: 'sz1',
        quantity: 4,
        unitPrice: 1000,
      },
      {
        subProductId: 'sp2',
        subProductName: 'B',
        quantity: 2,
        unitPrice: 500,
      },
    ],
    save() {
      this._saved = (this._saved || 0) + 1;
      return Promise.resolve(this);
    },
    ...overrides,
  };
}

test('applies a confirmed vendor return: deducts each line, posts return_out + ledger', async () => {
  const { deps, calls } = makeEnv({
    lots: { wh1: { currentQuantity: 50 } },
  });
  const vr = vendorReturn();
  const res = await applyVendorReturnStock(vr, { tenantId: 't1', userId: 'u1' }, deps);

  assert.equal(res.applied, true);
  assert.equal(res.lines, 2);
  assert.equal(vr.stockAdjusted, true);
  assert.equal(vr._saved, 1);

  // One row per line, each decremented by its returned qty.
  const sp1 = calls.saves.find((s) => s.subProduct === 'sp1');
  const sp2 = calls.saves.find((s) => s.subProduct === 'sp2');
  assert.equal(sp1.currentQuantity, 46);
  assert.equal(sp2.currentQuantity, 48);

  // return_out movements with a traceable reference.
  const outs = calls.movements.filter((m) => m.type === 'return_out');
  assert.equal(outs.length, 2);
  assert.ok(outs.every((m) => m.reference === 'Vendor return RET-2026-00001'));
  assert.ok(outs.every((m) => m.warehouse === 'wh1'));

  // InventoryMovement mirrors (return_out / out) link the PO + supplier.
  const led = calls.ledger.filter((m) => m.type === 'return_out');
  assert.equal(led.length, 2);
  assert.ok(led.every((m) => m.category === 'out'));
  assert.ok(led.every((m) => m.referenceType === 'vendor_return'));
  assert.ok(led.every((m) => m.relatedPurchaseOrder === 'po1'));
  assert.ok(led.every((m) => m.supplier === 'v1'));

  // recalc called once per subProduct.
  assert.deepEqual([...new Set(calls.recalcs)].sort(), ['sp1', 'sp2']);
});

test('is idempotent: never applies stock twice', async () => {
  const { deps, calls } = makeEnv({ lots: { wh1: { currentQuantity: 50 } } });
  const vr = vendorReturn({ stockAdjusted: true });
  const res = await applyVendorReturnStock(vr, { tenantId: 't1', userId: 'u1' }, deps);
  assert.deepEqual(res, { applied: false, reason: 'already-applied' });
  assert.equal(calls.movements.length, 0);
  assert.equal(calls.saves.length, 0);
  assert.equal(vr._saved, undefined);
});

test('requires a warehouse', async () => {
  const { deps } = makeEnv();
  await assert.rejects(
    applyVendorReturnStock(vendorReturn({ warehouse: null }), { tenantId: 't1', userId: 'u1' }, deps),
    /A warehouse is required/
  );
});

test('rejects before mutating when a line exceeds on-hand', async () => {
  const { deps, calls } = makeEnv({ lots: { wh1: { currentQuantity: 2 } } });
  const vr = vendorReturn(); // line A wants 4, warehouse has only 2
  await assert.rejects(
    applyVendorReturnStock(vr, { tenantId: 't1', userId: 'u1' }, deps),
    /Insufficient stock to return to the vendor/
  );
  // Nothing was touched.
  assert.equal(calls.saves.length, 0);
  assert.equal(calls.movements.length, 0);
  assert.equal(calls.ledger.length, 0);
  assert.equal(vr.stockAdjusted, false);
});

test('reverse restores stock and posts a returned movement', async () => {
  const { deps, calls } = makeEnv({ lots: { wh1: { currentQuantity: 46 } } });
  const vr = vendorReturn({ stockAdjusted: true });
  const res = await reverseVendorReturnStock(vr, { tenantId: 't1', userId: 'u1' }, deps);

  assert.equal(res.applied, true);
  assert.equal(vr.stockAdjusted, false);

  const sp1 = calls.saves.find((s) => s.subProduct === 'sp1');
  assert.equal(sp1.currentQuantity, 50);

  const ins = calls.movements.filter((m) => m.type === 'returned');
  assert.equal(ins.length, 2);
  assert.ok(ins.every((m) => m.reference.includes('restored')));

  const led = calls.ledger.filter((m) => m.type === 'return');
  assert.equal(led.length, 2);
  assert.ok(led.every((m) => m.category === 'in'));
});

test('reverse reinstates a row that was fully returned earlier', async () => {
  const { deps, calls } = makeEnv({ lots: {} }); // no rows anywhere
  const vr = vendorReturn({ stockAdjusted: true });
  const res = await reverseVendorReturnStock(vr, { tenantId: 't1', userId: 'u1' }, deps);
  assert.equal(res.applied, true);
  const created = calls.saves.filter((s) => s.currentQuantity === 4 || s.currentQuantity === 2);
  assert.equal(created.length, 2);
});

test('reverse is a no-op when stock was never applied', async () => {
  const { deps, calls } = makeEnv({ lots: { wh1: { currentQuantity: 50 } } });
  const vr = vendorReturn(); // stockAdjusted false
  const res = await reverseVendorReturnStock(vr, { tenantId: 't1', userId: 'u1' }, deps);
  assert.deepEqual(res, { applied: false, reason: 'not-applied' });
  assert.equal(calls.movements.length, 0);
  assert.equal(calls.saves.length, 0);
});

test('duplicate product-size lines cannot return more than the warehouse holds', async () => {
  const { deps, calls } = makeEnv({ lots: { wh1: { currentQuantity: 5 } } });
  const vr = vendorReturn({ items: [
    { subProductId: 'sp1', sizeId: 'sz1', quantity: 4 },
    { subProductId: 'sp1', sizeId: 'sz1', quantity: 4 },
  ] });
  await assert.rejects(applyVendorReturnStock(vr, { tenantId: 't1', userId: 'u1' }, deps), /Insufficient stock/);
  assert.equal(calls.saves.length, 0);
});

test('vendor return stock rejects invalid quantities instead of silently skipping lines', async () => {
  const { deps, calls } = makeEnv({ lots: { wh1: { currentQuantity: 5 } } });
  for (const quantity of [-2, 1.5, Infinity]) {
    const vr = vendorReturn({ items: [{ subProductId: 'sp1', sizeId: 'sz1', quantity }] });
    await assert.rejects(applyVendorReturnStock(vr, { tenantId: 't1', userId: 'u1' }, deps), /positive integer/);
  }
  assert.equal(calls.saves.length, 0);
});

test('vendor return ledger rows satisfy the real movement schema', async () => {
  const mongoose = require('mongoose');
  const Movement = require('../models/InventoryMovement');
  const { deps, calls } = makeEnv({ lots: { wh1: { currentQuantity: 5 } } });
  await applyVendorReturnStock(vendorReturn(), { tenantId: 't1', userId: 'u1' }, deps);
  const row = { ...calls.ledger[0] };
  for (const field of ['tenant', 'subProduct', 'size', 'warehouse', 'relatedPurchaseOrder', 'supplier', 'performedBy']) row[field] = new mongoose.Types.ObjectId();
  assert.equal(new Movement(row).validateSync(), undefined);
});

// ---------------------------------------------------------------------------
// Lots (WarehouseBatch): the returned purchase leaves its lot and stops
// holding its cost (user decision 2026-12-07).
// ---------------------------------------------------------------------------

// MIX: 10 units @1000 from an older PO, then po1 received 10 @1200 into the
// same batch number → blended 1100. FE expires sooner but is not po1's lot.
function lotScenario({ mixQuarantined = false, mixQty = 20 } = {}) {
  return {
    batches: [
      { _id: 'FE', tenant: 't1', warehouse: 'wh1', subProduct: 'sp1', size: 'sz1', batchNumber: 'FE', sourcePO: 'po0',
        quantity: 10, unitCost: 900, expiryDate: new Date('2027-01-01') },
      { _id: 'MIX', tenant: 't1', warehouse: 'wh1', subProduct: 'sp1', size: 'sz1', batchNumber: 'MIX', sourcePO: 'po0',
        quantity: mixQty, unitCost: 1100, expiryDate: new Date('2028-01-01'), quarantined: mixQuarantined },
      { _id: 'OTHER-WH', tenant: 't1', warehouse: 'wh2', subProduct: 'sp1', size: 'sz1', batchNumber: 'MIX', sourcePO: 'po1',
        quantity: 50, unitCost: 1200, expiryDate: null },
    ],
    po: { _id: 'po1', poNumber: 'PO-1', items: [
      { subProductId: 'sp1', sizeId: 'sz1', quantity: 10, receivedQty: 10, unitCost: 1200, receivedBatchNumber: 'MIX' },
    ] },
  };
}
const oneLine = (extra = {}) => vendorReturn({ items: [{ subProductId: 'sp1', sizeId: 'sz1', quantity: 4, unitPrice: 1200 }], ...extra });
const lot = (batches, id) => batches.find((b) => b._id === id);

test('vendor return takes units from the PO lot and unblends the PO cost', async () => {
  const { deps, batches } = makeEnv({ lots: { wh1: { currentQuantity: 30 } }, ...lotScenario() });
  const vr = oneLine();
  const res = await applyVendorReturnStock(vr, { tenantId: 't1', userId: 'u1' }, deps);
  assert.equal(res.lots, 1);
  // (20×1100 − 4×1200) / 16 = 1075; FEFO-earlier lot FE untouched.
  assert.deepEqual([lot(batches, 'MIX').quantity, lot(batches, 'MIX').unitCost], [16, 1075]);
  assert.deepEqual([lot(batches, 'FE').quantity, lot(batches, 'FE').unitCost], [10, 900]);
  assert.equal(lot(batches, 'OTHER-WH').quantity, 50, 'other warehouse never touched');
  assert.equal(vr.batchAllocations.length, 1);
  assert.equal(vr.batchAllocations[0].removedUnitCost, 1200);
});

test('cancelling the return restores the lot quantity and its exact blended cost', async () => {
  const { deps, batches } = makeEnv({ lots: { wh1: { currentQuantity: 30 } }, ...lotScenario() });
  const vr = oneLine();
  await applyVendorReturnStock(vr, { tenantId: 't1', userId: 'u1' }, deps);
  const res = await reverseVendorReturnStock(vr, { tenantId: 't1', userId: 'u1' }, deps);
  assert.equal(res.lots, 1);
  assert.deepEqual([lot(batches, 'MIX').quantity, lot(batches, 'MIX').unitCost], [20, 1100]);
  assert.deepEqual(vr.batchAllocations, []);
});

test('cancelling after the lot moved on re-blends the PO cost back in', async () => {
  const { deps, batches } = makeEnv({ lots: { wh1: { currentQuantity: 30 } }, ...lotScenario() });
  const vr = oneLine();
  await applyVendorReturnStock(vr, { tenantId: 't1', userId: 'u1' }, deps);
  lot(batches, 'MIX').quantity = 6; // 10 sold since at 1075
  await reverseVendorReturnStock(vr, { tenantId: 't1', userId: 'u1' }, deps);
  // (6×1075 + 4×1200) / 10 = 1125
  assert.deepEqual([lot(batches, 'MIX').quantity, lot(batches, 'MIX').unitCost], [10, 1125]);
});

test('quarantined lots are skipped; fallback FEFO lots keep their own cost', async () => {
  const { deps, batches } = makeEnv({ lots: { wh1: { currentQuantity: 30 } }, ...lotScenario({ mixQuarantined: true }) });
  const vr = oneLine();
  await applyVendorReturnStock(vr, { tenantId: 't1', userId: 'u1' }, deps);
  assert.equal(lot(batches, 'MIX').quantity, 20, 'quarantined lot untouched');
  assert.deepEqual([lot(batches, 'FE').quantity, lot(batches, 'FE').unitCost], [6, 900]);
  assert.equal(vr.batchAllocations[0].removedUnitCost, 0);
});

test('insufficient lot quantity depletes what exists and still deducts stock in full', async () => {
  const scenario = lotScenario({ mixQty: 2 });
  scenario.batches = scenario.batches.filter((b) => b._id !== 'FE');
  const { deps, calls, batches } = makeEnv({ lots: { wh1: { currentQuantity: 30 } }, ...scenario });
  const vr = oneLine();
  await applyVendorReturnStock(vr, { tenantId: 't1', userId: 'u1' }, deps);
  assert.equal(lot(batches, 'MIX').quantity, 0, 'never negative');
  assert.equal(lot(batches, 'MIX').unitCost, 1100, 'whole lot gone → cost kept, not distorted');
  assert.equal(calls.saves.find((s) => s.subProduct === 'sp1').currentQuantity, 26);
  assert.equal(vr.batchAllocations[0].quantity, 2);
  assert.equal(vr.stockAdjusted, true);
});

test('a lot drained by a concurrent sale is left as slack instead of failing half-way', async () => {
  const { deps, calls, batches } = makeEnv({ lots: { wh1: { currentQuantity: 30 } }, ...lotScenario() });
  const realUpdate = deps.WarehouseBatch.updateOne;
  deps.WarehouseBatch.updateOne = async (q, u) => { lot(batches, 'MIX').quantity = 1; return realUpdate(q, u); };
  const vr = oneLine();
  await applyVendorReturnStock(vr, { tenantId: 't1', userId: 'u1' }, deps);
  assert.deepEqual(vr.batchAllocations, []);
  assert.equal(calls.saves.find((s) => s.subProduct === 'sp1').currentQuantity, 26);
});

test('legacy returns without recorded allocations never touch lots on cancel', async () => {
  const { deps, calls } = makeEnv({ lots: { wh1: { currentQuantity: 30 } }, ...lotScenario() });
  await reverseVendorReturnStock(oneLine({ stockAdjusted: true }), { tenantId: 't1', userId: 'u1' }, deps);
  assert.equal(calls.batchUpdates.length, 0);
});

test('PO cost falls back to the return line price when the PO line has none', async () => {
  const scenario = lotScenario();
  scenario.po.items[0].unitCost = 0;
  const { deps, batches } = makeEnv({ lots: { wh1: { currentQuantity: 30 } }, ...scenario });
  await applyVendorReturnStock(oneLine(), { tenantId: 't1', userId: 'u1' }, deps);
  assert.equal(lot(batches, 'MIX').unitCost, 1075);
});

test('planLotDepletion prefers the PO lot by sourcePO even when another lot expires first', () => {
  const { planLotDepletion } = require('../services/vendorReturn.stock');
  const { allocations, remainder } = planLotDepletion([
    { _id: 'a', batchNumber: 'A', quantity: 5, expiryDate: new Date('2027-01-01') },
    { _id: 'b', batchNumber: 'B', quantity: 3, sourcePO: 'po1', expiryDate: new Date('2029-01-01') },
  ], 4, { poId: 'po1' });
  assert.deepEqual(allocations.map((a) => [a.batch, a.quantity, a.fromPO]), [['b', 3, true], ['a', 1, false]]);
  assert.equal(remainder, 0);
});
