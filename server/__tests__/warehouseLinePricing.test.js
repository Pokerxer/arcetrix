const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { getWarehouseLinePricing, openLotCost, soldPrice } = require('../services/warehouseLinePricing');

const oid = () => String(new mongoose.Types.ObjectId());
const T = oid(); const W = oid(); const SP = oid(); const SZ = oid(); const OTHER = oid();

function query(rows, calls, name) {
  return filter => {
    calls.push({ name, filter });
    const chain = { select: () => chain, populate: () => chain, sort: () => chain, limit: () => chain, lean: async () => rows };
    return chain;
  };
}

function deps({ exists = true, batches = [], movements = [], events = [] } = {}) {
  const calls = [];
  return {
    calls,
    Warehouse: { exists: async filter => { calls.push({ name: 'warehouse', filter }); return exists; } },
    WarehouseBatch: { find: query(batches, calls, 'batch') },
    InventoryMovement: { find: query(movements, calls, 'movement') },
    StockTransfer: { find: query([], calls, 'transfer') },
    getWarehouseProfitAnalysis: async (tenant, warehouse, params) => {
      calls.push({ name: 'analysis', tenant, warehouse, params });
      return { events };
    },
    now: () => new Date('2026-12-07T12:00:00Z'),
  };
}

test('open lot cost is weighted by units still on hand and ignores empty lots', () => {
  assert.deepEqual(openLotCost([
    { quantity: 2, unitCost: 9000 }, { quantity: 6, unitCost: 10000 },
    { quantity: 0, unitCost: 1 }, { quantity: 3, unitCost: 0 },
  ]), { averageCost: 9750, costedUnits: 8, uncostedUnits: 3 });
  assert.equal(openLotCost([]).averageCost, null);
});

test('sold price nets refunds, splits customers from transfers, reports last sale', () => {
  const sale = (over) => ({ channel: 'sale', subproductId: SP, sizeId: SZ, ...over });
  const result = soldPrice([
    sale({ eventId: 'sale', quantity: 2, revenue: 3427200, date: '2026-12-01', reference: 'R-1', documentType: 'pos' }),
    sale({ eventId: 'sale', quantity: 1, revenue: 1800000, date: '2026-12-04', reference: 'R-2', documentType: 'pos' }),
    sale({ eventId: 'refund-0', quantity: -1, revenue: -1713600, date: '2026-12-06', documentType: 'pos' }),
    sale({ eventId: 'sale', quantity: 5, revenue: 1, subproductId: OTHER }),
    sale({ channel: 'transfer', documentType: 'transfer', eventId: 'r1', quantity: 2, revenue: 3427200, date: '2026-12-05', reference: 'TRF-9', destination: 'Shop' }),
  ], SP, SZ);
  assert.deepEqual(result.customers, { unitsSold: 2, netRevenue: 35136, averagePrice: 17568 });
  assert.deepEqual(result.transfers, { unitsSold: 2, netRevenue: 34272, averagePrice: 17136 });
  assert.equal(result.unitsSold, 4);
  assert.equal(result.averagePrice, 17352);
  assert.equal(result.lastSale.reference, 'TRF-9');
  assert.equal(result.lastSale.unitPrice, 17136);
});

test('no sales gives a null average instead of dividing by zero', () => {
  const result = soldPrice([], SP, SZ);
  assert.equal(result.averagePrice, null);
  assert.equal(result.lastSale, null);
});

test('every query is scoped to tenant, warehouse and the line', async () => {
  const d = deps({
    batches: [{ quantity: 4, unitCost: 9520 }],
    movements: [
      { _id: oid(), type: 'transfer_in', unitCost: 9520, quantity: 4, reference: 'Transfer TRF-1', createdAt: '2026-12-03' },
      { _id: oid(), type: 'received', unitCost: 8800, quantity: 6, reference: 'PO-1', relatedPurchaseOrder: { _id: oid(), currency: 'NGN' }, createdAt: '2026-11-20' },
      { _id: oid(), type: 'received', unitCost: 50, quantity: 6, reference: 'PO-2', relatedPurchaseOrder: { _id: oid(), currency: 'USD' }, createdAt: '2026-11-19' },
      { _id: oid(), type: 'received', unitCost: 9999, quantity: 1, reference: 'PO-3', relatedPurchaseOrder: null, createdAt: '2026-11-18' },
      { _id: oid(), type: 'received', unitCost: 8000, quantity: 10, reference: 'Bulk import', createdAt: '2026-11-01' },
    ],
  });
  const data = await getWarehouseLinePricing(T, W, { subProduct: SP, size: SZ }, d);
  for (const call of d.calls.filter(c => c.name === 'batch' || c.name === 'movement')) {
    assert.equal(call.filter.tenant, T);
    assert.equal(call.filter.warehouse, W);
    assert.equal(call.filter.subProduct, SP);
    assert.equal(call.filter.size, SZ);
  }
  assert.deepEqual(d.calls.find(c => c.name === 'warehouse').filter, { _id: W, tenant: T });
  const analysis = d.calls.find(c => c.name === 'analysis');
  assert.equal(analysis.tenant, T);
  // One year fetched so the last sale can be older than the 30-day totals.
  assert.deepEqual(analysis.params, { start: '2025-12-08', end: '2026-12-07', channel: 'all', view: 'workspace' });
  assert.equal(data.cost.averageCost, 9520);
  assert.equal(data.cost.last.source, 'transfer');
  // USD PO and a PO from another tenant (populated as null) are not naira costs here.
  assert.deepEqual(data.cost.history.map(h => h.source), ['transfer', 'purchase', 'opening']);
  assert.ok(data.cost.history[1].purchaseOrderId);
});

test('another tenant\'s warehouse is not found and invalid ids are rejected', async () => {
  await assert.rejects(getWarehouseLinePricing(T, W, { subProduct: SP, size: SZ }, deps({ exists: false })), /Warehouse not found/);
  await assert.rejects(getWarehouseLinePricing(T, W, { subProduct: 'x', size: SZ }, deps()), /subProduct and size are required/);
  await assert.rejects(getWarehouseLinePricing(T, 'bad', { subProduct: SP, size: SZ }, deps()), /Warehouse not found/);
});

test('totals cover the last 30 days but the last sale may be older', () => {
  const sale = (over) => ({ channel: 'sale', subproductId: SP, sizeId: SZ, documentType: 'pos', ...over });
  const result = soldPrice([
    sale({ quantity: 6, revenue: 9840000, date: '2026-08-01T10:00:00Z', reference: 'OLD' }),
    sale({ quantity: 1, revenue: 1500000, date: '2026-07-01T10:00:00Z', reference: 'OLDER' }),
  ], SP, SZ, '2026-11-08');
  assert.equal(result.unitsSold, 0);
  assert.equal(result.averagePrice, null);
  assert.equal(result.lastSale.reference, 'OLD');
  assert.equal(result.lastSale.unitPrice, 16400);
});
