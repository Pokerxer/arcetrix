const assert = require('node:assert/strict');
const { test } = require('node:test');
const { transferProfitRows, posProfitRows } = require('../services/warehouseProfitRows');
const { summarizeProfit } = require('../services/warehouseProfitAnalysis');

test('outgoing transfer profit uses receipt quantities and reverses original lot costs', () => {
  const transfer = {
    _id: 'transfer', currency: 'NGN', transferNumber: 'TRF-1', destinationWarehouse: 'other',
    items: [{ subProductName: 'Whisky', quantity: 10, costPrice: 12000, receivedQty: 3 }],
    receipts: [{ _id: 'receipt', receivedAt: '2026-12-01', lines: [{ itemIndex: 0, quantity: 3 }] }],
    profitReceipts: [{ receiptId: 'receipt', lines: [{ itemIndex: 0, layers: [
      { quantity: 1, unitCost: 10000 }, { quantity: 2, unitCost: 10500 },
    ] }] }],
    returns: [{ returnedAt: '2026-12-02', lines: [{ itemIndex: 0, quantity: 1 }] }],
  };
  const rows = transferProfitRows(transfer);
  assert.deepEqual(rows.map(({ quantity, revenue, cost }) => [quantity, revenue, cost]), [
    [3, 3600000, 3100000], [-1, -1200000, -1000000],
  ]);
  assert.equal(summarizeProfit(rows).profit, 300000);
  assert.equal(transferProfitRows({ ...transfer, internalSale: false }).length, 0);
  assert.equal(summarizeProfit(transferProfitRows({ ...transfer, profitReceipts: [] })).profit, null);
});

test('POS sales attribute discounts and returns to the stock location on each line', () => {
  const order = {
    _id: 'receipt', paymentStatus: 'paid', source: 'pos', currency: 'NGN',
    totalAmount: 30000, createdAt: '2026-12-01',
    items: [
      { tenant: 'tenant', warehouse: 'here', quantity: 2, itemSubtotal: 20000, vendorPriceAtPurchase: 8000 },
      { tenant: 'tenant', warehouse: 'other', quantity: 1, itemSubtotal: 10000, vendorPriceAtPurchase: 1000 },
    ],
    refunds: [{ refundedAt: '2026-12-02', totalRefunded: 10000, items: [{ orderItemIndex: 0, amount: 10000, quantity: 1 }] }],
  };
  const rows = posProfitRows(order, 'tenant', 'here');
  assert.deepEqual(rows.map(({ quantity, revenue, cost }) => [quantity, revenue, cost]), [
    [2, 2000000, 1600000], [-1, -1000000, -800000],
  ]);
  assert.equal(summarizeProfit(rows).profit, 200000);
  assert.equal(posProfitRows(order, 'other', 'here').length, 0);
  assert.equal(posProfitRows({ ...order, isVoided: true }, 'tenant', 'here').length, 0);
});

test('warehouse checks tenant ownership before reading the report', async () => {
  const { getWarehouseProfitAnalysis } = require('../services/warehouseProfitAnalysis');
  const warehouse = '507f1f77bcf86cd799439011';
  await assert.rejects(getWarehouseProfitAnalysis('tenant', warehouse, {
    start: '2026-12-01', end: '2026-12-02',
  }, {
    Warehouse: { exists: async filter => {
      assert.deepEqual(filter, { _id: warehouse, tenant: 'tenant' });
      return false;
    } },
  }), /Warehouse not found/);
});

test('profit filters select transaction days in Lagos, preserve currencies and total across pages', () => {
  const { reportRows } = require('../services/warehouseProfitAnalysis');
  const base = {
    channel: 'sale', currency: 'NGN', product: 'Wine', productId: 'wine',
    variant: '', quantity: 1, revenue: 1200000, cost: 1000000, date: '2026-12-01T23:05:00Z',
  };
  const rows = Array.from({ length: 28 }, (_, index) => ({ ...base, documentId: String(index) }));
  rows.push({ ...base, currency: 'USD' }, { ...base, date: '2026-12-01T22:59:00Z' },
    { ...base, channel: 'transfer', cost: null, revenue: 2000000 });
  const report = reportRows(rows, {
    start: new Date('2026-12-01T23:00:00Z'), end: new Date('2026-12-02T23:00:00Z'),
    channel: 'all', currency: 'NGN', search: 'wine', group: 'day', page: 2,
  });
  assert.equal(report.count, 29);
  assert.equal(report.rows.length, 4);
  assert.equal(report.groups[0].label, '2026-12-02');
  assert.equal(report.total.profit, 5600000);
  assert.equal(report.total.missingCost, 1);
  assert.equal(report.transfers.profit, null);
});

test('manual sales exclude reconciled POS fulfillments and reverse stock once', () => {
  const { salesOrderProfitRows } = require('../services/warehouseProfitSales');
  const order = {
    soNumber: 'SO-1',
    items: [{ _id: 'line', subproduct: 'whisky', quantity: 4, lineTotal: 48000, returnedQty: 3 }],
    fulfillments: [
      { warehouseId: 'wh', at: '2026-12-01', ref: 'RCPT-1', items: [{ lineId: 'line', qty: 2 }] },
      { warehouseId: 'wh', at: '2026-12-01', items: [{ lineId: 'line', qty: 2, profitUnitCost: 10000 }] },
    ],
  };
  const rows = salesOrderProfitRows(order, 'wh', new Set(['RCPT-1']), [
    { subProduct: 'whisky', quantity: 3, date: '2026-12-02' },
  ]);
  assert.deepEqual(rows.map(row => [row.quantity, row.revenue, row.cost]), [
    [2, 2400000, 2000000], [-1, -1200000, -1000000],
  ]);
});

test('transfer source costs are hidden from ordinary transfer JSON', () => {
  const StockTransfer = require('../models/StockTransfer');
  const doc = new StockTransfer({ profitReceipts: [{ lines: [{ itemIndex: 0, layers: [{ quantity: 1, unitCost: 10000 }] }] }] });
  assert.equal(doc.toObject().profitReceipts[0].lines[0].layers[0].unitCost, 10000);
  assert.equal(Object.hasOwn(doc.toJSON(), 'profitReceipts'), false);
});

test('dates linked POS stock returns using shipment evidence across receipts', () => {
  const { dateLinkedPOSReturns } = require('../services/warehouseProfitReturnDates');
  const source = { source: 'sales', salesOrderId: 'SO', items: [{ orderItemIndex: 0, quantity: 1 }] };
  const first = { _id: 'a', createdAt: '2026-11-01', items: [{ subproduct: 'sku' }], refunds: [source] };
  const second = { ...first, _id: 'b', createdAt: '2026-11-02' };
  const dated = dateLinkedPOSReturns([second, first], new Map([['SO', [
    { _id: 'r1', subProduct: 'sku', quantity: 1, date: '2026-12-01' },
    { _id: 'r2', subProduct: 'sku', quantity: 1, date: '2026-12-02' },
  ]]]));
  assert.deepEqual(dated.map(order => [order._id, order.refunds[0].refundedAt]), [
    ['a', '2026-12-01'], ['b', '2026-12-02'],
  ]);
});

test('warehouse report combines saved POS and transfer rows only at the chosen location', async () => {
  const { getWarehouseProfitAnalysis } = require('../services/warehouseProfitAnalysis');
  const warehouse = '507f1f77bcf86cd799439011';
  const tenant = '507f1f77bcf86cd799439012';
  const effective = new Date('2026-12-01T10:00:00Z');
  const fixture = (rows) => ({
    select() { return this; },
    populate() { return this; },
    async lean() { return rows; },
  });
  const data = await getWarehouseProfitAnalysis(tenant, warehouse, {
    start: '2026-12-01', end: '2026-12-02',
  }, {
    Warehouse: { exists: async ({ _id, tenant: owner }) => _id === warehouse && owner === tenant },
    Order: { find: (filter) => {
      assert.deepEqual(filter.$and[0].$or[0], { items: { $elemMatch: { tenant, warehouse } } });
      return fixture([{
        _id: 'pos', receiptNumber: 'POS-1', source: 'pos', paymentStatus: 'paid',
        totalAmount: 10000, createdAt: effective,
        items: [{ quantity: 1, itemSubtotal: 10000, vendorPriceAtPurchase: 8000, tenant, warehouse }],
      }]);
    } },
    StockTransfer: { find: (filter) => {
      assert.equal(filter.tenant, tenant);
      assert.equal(filter.sourceWarehouse, warehouse);
      return fixture([{
        _id: 'transfer', transferNumber: 'TRF-1', internalSale: true,
        items: [{ quantity: 1, costPrice: 12000, subProductName: 'Wine' }],
        receipts: [{ _id: 'receipt', receivedAt: effective, lines: [{ itemIndex: 0, quantity: 1 }] }],
        profitReceipts: [{ receiptId: 'receipt', lines: [{ itemIndex: 0, layers: [{ quantity: 1, unitCost: 10000 }] }] }],
      }]);
    } },
    SalesOrder: { find: () => fixture([]) },
    InventoryMovement: { find: () => fixture([]) },
    linkedReturns: { projectPOSReturns: async orders => orders },
  });
  assert.equal(data.sales.profit, 200000);
  assert.equal(data.transfers.profit, 200000);
  assert.equal(data.total.profit, 400000);
  assert.equal(data.total.quantity, 2);
});

test('analysis workspace receives the entire filtered event set with source and receipt identity', async () => {
  const { getWarehouseProfitAnalysis } = require('../services/warehouseProfitAnalysis');
  const warehouse = '507f1f77bcf86cd799439011';
  const event = {
    _id: 'transfer', transferNumber: 'TRF-1', internalSale: true,
    items: [{ quantity: 30, costPrice: 12000, subProductName: 'Wine' }],
    receipts: Array.from({ length: 30 }, (_, index) => ({
      _id: String(index), receivedAt: new Date('2026-12-01T10:00:00Z'), lines: [{ itemIndex: 0, quantity: 1 }],
    })),
  };
  const warehouseDeps = {
    Warehouse: { exists: async () => true },
    StockTransfer: { find: () => ({
      select() { return this; }, populate() { return this; },
      async lean() { return [event, { ...event, currency: 'USD' }]; },
    }) },
  };
  const period = { start: '2026-12-01', end: '2026-12-01', channel: 'transfer' };
  const page = await getWarehouseProfitAnalysis('tenant', warehouse, period, warehouseDeps);
  const workspace = await getWarehouseProfitAnalysis('tenant', warehouse, { ...period, view: 'workspace' }, warehouseDeps);
  assert.equal(page.rows.length, 25);
  assert.equal(workspace.events.length, 30);
  assert.ok(workspace.events.every(row => row.currency === 'NGN' && row.channel === 'transfer'));
  assert.equal(new Set(workspace.events.map(row => row.eventId)).size, 30);
});

test('transfer tax uses the posted receipt snapshot and full returns reverse its exact minor units', () => {
  const transfer = {
    _id: 'transfer', internalSale: true,
    items: [{ subProductName: 'Whisky', quantity: 3, costPrice: 10, taxRate: 10 }],
    receipts: [{ _id: 'receipt', receivedAt: '2026-12-01', lines: [{ itemIndex: 0, quantity: 3, taxMinor: 2 }] }],
    returns: ['02', '03', '04'].map(day => ({ returnedAt: `2026-12-${day}`, lines: [{ itemIndex: 0, quantity: 1 }] })),
  };
  const rows = transferProfitRows(transfer);
  assert.deepEqual(rows.map(row => row.tax || 0), [2, -1, 0, -1]);
  assert.equal(summarizeProfit(rows).tax, 0);
  assert.equal(summarizeProfit(rows).taxCharged, 2);
  assert.equal(summarizeProfit(rows).taxOnReturns, 2);
});

test('manual sales allocate the recorded line tax across fulfillments without discounting it again', () => {
  const { salesOrderProfitRows } = require('../services/warehouseProfitSales');
  const order = {
    _id: 'order', couponDiscount: 3,
    items: [{ _id: 'product', quantity: 3, unitPrice: 10, lineTotal: 30, taxAmount: 0.02 }],
    fulfillments: ['01', '02', '03'].map(day => ({
      warehouseId: 'here', at: `2026-12-${day}`, items: [{ lineId: 'product', qty: 1 }],
    })),
  };
  assert.deepEqual(salesOrderProfitRows(order, 'here', new Set()).map(row => row.tax), [1, 0, 1]);
});

test('successive POS returns allocate the original tax without creating rounding drift', () => {
  const order = {
    _id: 'receipt', paymentStatus: 'paid', source: 'pos',
    totalAmount: 30.02, createdAt: '2026-12-01',
    items: [{ tenant: 'tenant', warehouse: 'here', quantity: 3, itemSubtotal: 30, taxAmount: 0.02 }],
    refunds: ['02', '03', '04'].map(refundedAt => ({
      refundedAt: `2026-12-${refundedAt}`, totalRefunded: 10,
      items: [{ orderItemIndex: 0, amount: 10, quantity: 1 }],
    })),
  };
  const rows = posProfitRows(order, 'tenant', 'here');
  assert.deepEqual(rows.map(row => row.tax || 0), [2, -1, 0, -1]);
  assert.deepEqual(rows.map(row => row.revenue), [3000, -1000, -1000, -1000]);
});

test('a transfer at 115,000 plus 7.5% tax earns 15,000 from a recorded 100,000 cost', () => {
  const rows = transferProfitRows({
    _id: 'transfer', internalSale: true, transferNumber: 'TRF-1',
    items: [{ subProductName: 'Whisky', quantity: 1, costPrice: 115000, taxRate: 7.5 }],
    receipts: [{ _id: 'receipt', receivedAt: '2026-12-01', lines: [{ itemIndex: 0, quantity: 1, taxMinor: 862500 }] }],
    profitReceipts: [{ receiptId: 'receipt', lines: [{ itemIndex: 0, layers: [{ quantity: 1, unitCost: 100000 }] }] }],
  });
  const totals = summarizeProfit(rows);
  assert.equal(totals.revenue, 11500000);
  assert.equal(totals.cost, 10000000);
  assert.equal(totals.tax, 862500);
  assert.equal(totals.revenue + totals.tax, 12362500);
  assert.equal(totals.profit, 1500000);
  assert.equal(totals.margin, 15000 / 115000);
});

test('a cash settlement of an already recorded Sales return still appears in the POS report', () => {
  const order = {
    _id: 'paid', paymentStatus: 'refunded', totalAmount: 115, createdAt: '2026-12-01',
    items: [{ tenant: 'tenant', warehouse: 'here', quantity: 1, itemSubtotal: 115, vendorPriceAtPurchase: 100 }],
    refunds: [
      { source: 'sales', refundedAt: '2026-12-02', items: [{ orderItemIndex: 0, quantity: 1 }] },
      { refundedAt: '2026-12-03', totalRefunded: 115,
        items: [{ orderItemIndex: 0, quantity: 1, salesReturnedQuantity: 1, amount: 115 }] },
    ],
  };
  assert.deepEqual(posProfitRows(order, 'tenant', 'here').map(row => [row.quantity, row.revenue, row.cashRefund || 0]), [
    [1, 11500, 0], [-1, -11500, 0], [0, 0, 11500],
  ]);
});

test('a manual sale reconciles rounding across products and partial fulfillments', () => {
  const { salesOrderProfitRows } = require('../services/warehouseProfitSales');
  const items = ['a', 'b', 'c'].map(_id => ({ _id, quantity: 3, lineTotal: 0.01, unitPrice: 0.01 / 3 }));
  const order = {
    couponDiscount: 0.01, items,
    fulfillments: ['01', '02', '03'].map(day => ({ warehouseId: 'here', at: `2026-12-${day}`,
      items: items.map(item => ({ lineId: item._id, qty: 1 })) })),
  };
  const rows = salesOrderProfitRows(order, 'here', new Set());
  assert.equal(rows.reduce((sum, row) => sum + row.revenue, 0), 2);
  assert.equal(rows.reduce((sum, row) => sum + row.gross, 0), 3);
});

test('returning units from an incompletely costed transfer keeps unavailable profit unavailable', () => {
  const transfer = {
    _id: 'transfer', internalSale: true,
    items: [{ subProductName: 'Whisky', quantity: 2, costPrice: 115 }],
    receipts: [{ _id: 'receipt', receivedAt: '2026-12-01', lines: [{ itemIndex: 0, quantity: 2 }] }],
    profitReceipts: [{ receiptId: 'receipt', lines: [{ itemIndex: 0, layers: [{ quantity: 1, unitCost: 100 }] }] }],
    returns: [{ returnedAt: '2026-12-02', lines: [{ itemIndex: 0, quantity: 1 }] }],
  };
  const rows = transferProfitRows(transfer);
  assert.deepEqual(rows.map(row => row.cost), [null, null]);
  assert.equal(summarizeProfit(rows).profit, null);
});
