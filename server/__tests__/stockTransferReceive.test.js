// server/__tests__/stockTransferReceive.test.js
//
// Pins the receive half of transfer-as-purchase (Task 4): each receive line
// must move batches FEFO at the line's effective landed cost, dec/inc
// WarehouseStock on both sides, post a transfer_out/transfer_in movement pair,
// and recalc each touched SubProduct once. Validation rejects over-receiving
// and unknown item indexes before any stock is touched.
//
// Deps are injected, so no MongoDB is involved. Two adaptations vs the plan
// sketch, both sanctioned:
//   - makeDeps' fake WarehouseStock.findOne returns a source lot (999 units)
//     for source-warehouse queries and null for destination queries — the
//     service throws "Insufficient stock" when the source lot is missing.
//   - baseTransfer uses deliveryCharge 120 so line 0 carries a ₦100 charge
//     share ("eff 1000 + 10/unit share = 1010") under the landed weight-share
//     math in stockTransfer.money.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const { receiveStockTransferLines } = require('../services/stockTransferReceive');

function makeDeps() {
  const calls = { moved: [], stock: [], movements: [], invMovements: [], recalcs: [] };

  // Source warehouse has stock; destination starts with no lot (exercises the
  // create-new-lot branch). currentQuantity defaults to 0 like the real schema.
  class FakeWarehouseStock {
    constructor(init) {
      Object.assign(this, { currentQuantity: 0 }, init);
    }
    async save() {
      calls.stock.push({ ...this });
      return this;
    }
    static async findOne(q) {
      if (q && String(q.warehouse) === 'srcW') {
        return new FakeWarehouseStock({
          tenant: q.tenant,
          warehouse: q.warehouse,
          subProduct: q.subProduct,
          size: q.size,
          currentQuantity: 999,
        });
      }
      return null;
    }
  }

  return {
    deps: {
      batchService: {
        async transferBatchesFefo(a) { calls.moved.push(a); return [{ quantity: a.quantity, unitCost: 800 }]; },
      },
      WarehouseStock: FakeWarehouseStock,
      WarehouseMovement: {
        async create(docs) { calls.movements.push(...docs); return docs; },
      },
      InventoryMovement: {
        async create(docs) { calls.invMovements.push(...docs); return docs; },
      },
      recalcSubProductStock: async (id) => calls.recalcs.push(String(id)),
    },
    calls,
  };
}

test('captures the configured source cost for units without a costed batch', async () => {
  const { deps } = makeDeps();
  deps.batchService.transferBatchesFefo = async () => [
    { quantity: 1, unitCost: 700 }, { quantity: 1, unitCost: 0 },
  ];
  const query = value => ({ sort() { return this; }, select() { return this; }, populate() { return this; }, async lean() { return value; } });
  deps.InventoryMovement.find = filter => {
    assert.equal(filter.warehouse, 'srcW');
    return query([{ unitCost: 750, relatedPurchaseOrder: { currency: 'USD' } }]);
  };
  deps.Size = { findOne: filter => {
    assert.deepEqual(filter, { _id: 'sz1', tenant: 't1', subproduct: 'sp1' });
    return query({ costPrice: 800 });
  } };
  const costLines = await receiveStockTransferLines({
    transfer: baseTransfer(), tenantId: 't1', userId: 'u1', lines: [{ itemIndex: 0, quantity: 3 }],
  }, deps);
  assert.deepEqual(costLines[0].layers, [
    { quantity: 1, unitCost: 700 },
    { quantity: 1, unitCost: 800, estimated: true },
    { quantity: 1, unitCost: 800, estimated: true },
  ]);
});

const baseTransfer = () => ({
  transferNumber: 'TRF-2026-000001',
  sourceWarehouse: 'srcW',
  destinationWarehouse: 'dstW',
  deliveryCharge: 120,
  items: [
    { subProductId: 'sp1', sizeId: 'sz1', subProductName: 'A', quantity: 10, receivedQty: 0, costPrice: 1000, discountRate: 0, taxRate: 0 },
    { subProductId: 'sp2', sizeId: null, subProductName: 'B', quantity: 4, receivedQty: 2, costPrice: 500, taxRate: 10 },
  ],
});

test('moves batches at each line’s effective unit cost and records movements', async () => {
  const { deps, calls } = makeDeps();
  const transfer = baseTransfer();
  // line0: eff 1000 + 10/share = 1010; line1: 550×1.1=605
  const costLines = await receiveStockTransferLines(
    { transfer, tenantId: 't1', userId: 'u1', lines: [{ itemIndex: 0, quantity: 6 }] },
    deps
  );
  assert.deepEqual(calls.moved[0], {
    tenantId: 't1', subProduct: 'sp1', size: 'sz1',
    fromWarehouse: 'srcW', toWarehouse: 'dstW', quantity: 6,
    destUnitCost: 1010, captureSourceCost: true,
  });
  assert.deepEqual(costLines, [{ itemIndex: 0, layers: [{ quantity: 6, unitCost: 800 }] }]);
  assert.equal(calls.movements.length, 2);
  assert.equal(calls.movements[0].type, 'transfer_out');
  assert.equal(calls.movements[1].type, 'transfer_in');
  assert.match(calls.movements[1].reference, /Transfer TRF-2026-000001/);
  assert.deepEqual(calls.recalcs, ['sp1']);

  // The pair is mirrored into the unified product ledger (InventoryMovement).
  assert.equal(calls.invMovements.length, 2);
  const [outLedger, inLedger] = calls.invMovements;
  assert.equal(outLedger.type, 'transfer_out');
  assert.equal(outLedger.category, 'transfer');
  assert.equal(outLedger.quantity, 6);
  assert.equal(outLedger.quantityBefore, 999);
  assert.equal(outLedger.quantityAfter, 993);
  assert.equal(outLedger.warehouse, 'srcW');
  assert.equal(outLedger.sourceWarehouse, 'srcW');
  assert.equal(outLedger.destinationWarehouse, 'dstW');
  assert.equal(inLedger.type, 'transfer_in');
  assert.equal(inLedger.quantityBefore, 0);
  assert.equal(inLedger.quantityAfter, 6);
  assert.equal(inLedger.warehouse, 'dstW');
  // The arrival is priced at what the destination paid, so an onward transfer
  // or sale from there has a real cost; the departure stays unpriced.
  assert.equal(calls.movements[1].unitCost, 1010);
  assert.equal(calls.movements[0].unitCost, undefined);
  assert.equal(inLedger.unitCost, 1010);
  assert.equal(inLedger.totalCost, 6060);
  assert.equal(outLedger.unitCost, undefined);
  for (const l of [outLedger, inLedger]) {
    assert.equal(l.reference, 'Transfer TRF-2026-000001');
    assert.equal(l.referenceType, 'transfer');
    assert.equal(l.tenant, 't1');
    assert.equal(l.performedBy, 'u1');
    assert.equal(l.source, 'system');
  }
});

test('rejects receiving more than outstanding', async () => {
  const { deps } = makeDeps();
  await assert.rejects(
    receiveStockTransferLines(
      { transfer: baseTransfer(), tenantId: 't1', userId: 'u1', lines: [{ itemIndex: 1, quantity: 3 }] },
      deps
    ),
    /outstanding/i
  );
});

test('rejects an unknown item index', async () => {
  const { deps } = makeDeps();
  await assert.rejects(
    receiveStockTransferLines(
      { transfer: baseTransfer(), tenantId: 't1', userId: 'u1', lines: [{ itemIndex: 9, quantity: 1 }] },
      deps
    ),
    /invalid/i
  );
});

test('receiving a held (dispatched) line consumes the source hold with the stock', async () => {
  const { deps, calls } = makeDeps();
  const base = deps.WarehouseStock;
  deps.WarehouseStock = class extends base {
    static async findOne(q) {
      const row = await base.findOne(q);
      if (row) row.reservedQuantity = 12; // 10 held by this transfer + 2 by others
      return row;
    }
  };
  const transfer = baseTransfer();
  transfer.items[0].heldQty = 10;
  await receiveStockTransferLines({ transfer, tenantId: 't1', userId: 'u1', lines: [{ itemIndex: 0, quantity: 6 }] }, deps);
  const source = calls.stock.find(row => row.warehouse === 'srcW');
  assert.equal(source.currentQuantity, 993);
  assert.equal(source.reservedQuantity, 6);
  assert.equal(transfer.items[0].heldQty, 4);
});

test('a foreign-currency transfer arrival is left unpriced', async () => {
  const { deps, calls } = makeDeps();
  await receiveStockTransferLines({
    transfer: { ...baseTransfer(), currency: 'USD' }, tenantId: 't1', userId: 'u1',
    lines: [{ itemIndex: 0, quantity: 2 }],
  }, deps);
  assert.equal(calls.movements[1].unitCost, undefined);
  assert.equal(calls.invMovements[1].unitCost, undefined);
});
