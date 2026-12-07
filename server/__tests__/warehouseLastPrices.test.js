const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { lastCostsByLine, pickLastCosts, lastSalesFromEvents, getWarehouseLastSales } = require('../services/warehouseLastPrices');

const oid = () => String(new mongoose.Types.ObjectId());
const T = oid(); const W = oid(); const A = oid(); const B = oid(); const SZ = oid();

const arrival = over => ({ _id: oid(), subProduct: A, size: SZ, quantity: 6, ...over });

test('last cost per line is the newest valid arrival, skipping foreign and other-tenant POs', () => {
  const last = pickLastCosts([
    arrival({ type: 'received', unitCost: 50, reference: 'PO-USD', relatedPurchaseOrder: { _id: oid(), currency: 'USD' }, createdAt: '2026-12-05' }),
    arrival({ type: 'received', unitCost: 9999, reference: 'PO-X', relatedPurchaseOrder: null, createdAt: '2026-12-04' }),
    arrival({ type: 'received', unitCost: 13600, reference: 'PO-1', relatedPurchaseOrder: { _id: oid(), currency: 'NGN' }, createdAt: '2026-12-01' }),
    arrival({ type: 'received', unitCost: 12000, reference: 'Bulk import', createdAt: '2026-10-01' }),
    arrival({ subProduct: B, type: 'transfer_in', unitCost: 6752, reference: 'Transfer TRF-9', createdAt: '2026-11-02' }),
  ]);
  assert.equal(last.get(`${A}|${SZ}`).unitCost, 13600);
  assert.equal(last.get(`${A}|${SZ}`).source, 'purchase');
  assert.equal(last.get(`${B}|${SZ}`).source, 'transfer');
  assert.equal(last.size, 2);
});

function aggregateDeps(groups, orders = [], transfers = []) {
  const calls = [];
  const chain = rows => ({ select: () => chain(rows), lean: async () => rows });
  return {
    calls,
    InventoryMovement: { aggregate: async pipeline => { calls.push({ name: 'aggregate', pipeline }); return groups; } },
    PurchaseOrder: { find: filter => { calls.push({ name: 'po', filter }); return chain(orders); } },
    StockTransfer: { find: filter => { calls.push({ name: 'transfer', filter }); return chain(transfers); } },
  };
}

test('batched last cost is one tenant + warehouse scoped aggregate and drops returned transfers', async () => {
  const po = oid();
  const d = aggregateDeps([
    { arrivals: [
      arrival({ type: 'transfer_in', unitCost: 9675, reference: 'Transfer TRF-16', createdAt: new Date('2026-12-03') }),
      arrival({ type: 'received', unitCost: 6000, reference: 'PO-1', relatedPurchaseOrder: po, createdAt: new Date('2026-11-01') }),
    ] },
  ], [{ _id: po, currency: 'NGN' }], [
    { transferNumber: 'TRF-16', items: [{ subProductId: A, sizeId: SZ, receivedQty: 12, returnedQty: 12 }] },
  ]);
  const last = await lastCostsByLine(T, W, d);
  const match = d.calls.find(c => c.name === 'aggregate').pipeline[0].$match;
  assert.equal(String(match.tenant), T);
  assert.equal(String(match.warehouse), W);
  assert.equal(d.calls.find(c => c.name === 'po').filter.tenant, T);
  assert.equal(d.calls.find(c => c.name === 'transfer').filter.destinationWarehouse, W);
  assert.equal(last.get(`${A}|${SZ}`).unitCost, 6000);
  assert.equal(await lastCostsByLine('t', 'w', d).then(m => m.size), 0);
});

test('last sales are grouped per line from one analysis run', async () => {
  const events = [
    { subproductId: A, sizeId: SZ, quantity: 2, revenue: 8000000, date: '2026-12-01', documentType: 'pos', reference: 'R-1' },
    { subproductId: A, sizeId: SZ, quantity: 1, revenue: 3800000, date: '2026-12-04', documentType: 'pos', reference: 'R-2' },
    { subproductId: A, sizeId: SZ, quantity: -1, revenue: -3800000, date: '2026-12-05', documentType: 'pos' },
    { subproductId: B, sizeId: SZ, quantity: 12, revenue: 19680000, date: '2026-11-20', documentType: 'transfer', reference: 'TRF-2' },
  ];
  const result = lastSalesFromEvents(events);
  assert.equal(result.lines[`${A}|${SZ}`].unitPrice, 38000);
  assert.equal(result.lines[`${B}|${SZ}`].unitPrice, 16400);

  const calls = [];
  const data = await getWarehouseLastSales(T, W, {
    Warehouse: { exists: async filter => { calls.push(filter); return true; } },
    getWarehouseProfitAnalysis: async (tenant, warehouse, params) => { calls.push({ tenant, warehouse, params }); return { events }; },
    now: () => new Date('2026-12-07T12:00:00Z'),
  });
  assert.deepEqual(calls[0], { _id: W, tenant: T });
  assert.deepEqual(calls[1].params, { start: '2025-12-08', end: '2026-12-07', channel: 'all', view: 'workspace' });
  assert.equal(Object.keys(data.lines).length, 2);
  await assert.rejects(getWarehouseLastSales(T, W, { Warehouse: { exists: async () => false } }), /Warehouse not found/);
});
