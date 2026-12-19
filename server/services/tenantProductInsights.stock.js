const { freshMinimum } = require('./restock/minimum');
const { known } = require('./tenantProductInsights.rules');
const { configuredMinimum } = require('./stockLevel');
const id = (v) => String(v?._id || v || '');
// Thresholds follow the shared stock-status rule (services/stockLevel.js), so
// /notifications and /warehouses/analysis call the same lines low/out.
// `onHand` is carried so the client can tell "out" (nothing on hand) from
// "fully reserved" (low).
function normalizeStock(sp, ledger, sizes, now = new Date(), settings = {}) {
  const threshold = (minStockLevel, productThreshold = sp.lowStockThreshold) =>
    configuredMinimum({ minStockLevel, productThreshold }, settings).units;
  const available = (onHand, reserved = 0) =>
    known(onHand) && known(reserved) ? Math.max(0, onHand - reserved) : null;
  let stock;
  if (ledger.length)
    stock = ledger.map((r) => ({
      warehouseId: id(r.warehouse),
      sizeId: id(r.size),
      warehouseName: r.warehouse?.name,
      sizeName: r.size?.displayName || r.size?.size,
      available: r.invalidReference
        ? null
        : available(r.currentQuantity, r.reservedQuantity),
      onHand:
        r.invalidReference || !known(r.currentQuantity)
          ? null
          : r.currentQuantity,
      stockRecordId: r.invalidReference ? undefined : id(r),
      automaticMinimum: r.automaticMinimum,
      configuredThreshold: threshold(r.minStockLevel),
      threshold:
        freshMinimum(r.automaticMinimum, now)?.units ??
        threshold(r.minStockLevel),
    }));
  else if (sizes.length)
    stock = sizes.map((r) => ({
      sizeId: id(r),
      sizeName: r.displayName || r.size,
      available: available(r.stock, r.reservedStock),
      onHand: known(r.stock) ? r.stock : null,
      threshold: threshold(undefined, known(r.lowStockThreshold) ? r.lowStockThreshold : sp.lowStockThreshold),
    }));
  else
    stock = [
      {
        available: known(sp.availableStock) ? sp.availableStock : null,
        threshold: threshold(undefined),
      },
    ];
  const totalAvailable = stock.every((r) => known(r.available))
    ? stock.reduce((n, r) => n + r.available, 0)
    : null;
  return { stock, totalAvailable };
}
async function getStockSnapshots(
  tenantId,
  products,
  { now = new Date(), settings } = {},
) {
  const WarehouseStock = require('../models/WarehouseStock');
  const Size = require('../models/Size');
  require('../models/Warehouse');
  const ids = products.map((p) => p._id);
  const [ledger, sizes, warehouseSettings] = await Promise.all([
    WarehouseStock.find({ tenant: tenantId, subProduct: { $in: ids } })
      .select(
        'subProduct warehouse size currentQuantity reservedQuantity minStockLevel +automaticMinimum',
      )
      .populate({
        path: 'warehouse',
        match: { tenant: tenantId },
        select: 'name',
      })
      .populate({
        path: 'size',
        match: { tenant: tenantId, subproduct: { $in: ids } },
        select: 'size displayName subproduct',
      })
      .lean(),
    Size.find({ tenant: tenantId, subproduct: { $in: ids } })
      .select(
        'subproduct stock reservedStock size displayName lowStockThreshold',
      )
      .lean(),
    // Tenant fallback minimum for the shared stock-status rule.
    settings !== undefined
      ? settings
      : require('../models/Tenant')
          .findById(tenantId)
          .select('warehouseSettings.lowStockThreshold')
          .lean()
          .then((t) => t?.warehouseSettings || {}),
  ]);
  return new Map(
    products.map((sp) => [
      id(sp),
      normalizeStock(
        sp,
        ledger
          .filter((r) => id(r.subProduct) === id(sp))
          .map((r) => ({
            ...r,
            invalidReference:
              !r.warehouse || !r.size || id(r.size.subproduct) !== id(sp),
          })),
        sizes.filter((r) => id(r.subproduct) === id(sp)),
        now,
        warehouseSettings || {},
      ),
    ]),
  );
}
module.exports = { normalizeStock, getStockSnapshots };
