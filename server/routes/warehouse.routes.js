// routes/warehouse.routes.js
const express = require('express');
const router = express.Router();
const c = require('../controllers/warehouse.controller');
const { protect, attachTenant, tenantAdminOrSuperAdmin, tenantUserOnly, requireOwnTenant } = require('../middleware/auth.middleware');

router.use(protect);
router.use(attachTenant);
// Tenant-owned module: POS, sales, purchases and inventory data belongs to a
// single tenant. requireOwnTenant takes the tenant from the JWT claim only —
// no x-tenant-slug/?tenant= pivot, no client-supplied tenantId, no admin bypass.
router.use(requireOwnTenant);

router.get('/:id/history/products', tenantAdminOrSuperAdmin, require('../controllers/warehouseHistoryProducts.controller'));

router.get('/:id/profit-analysis', tenantAdminOrSuperAdmin, require('../controllers/warehouseProfitAnalysis.controller'));

router.get('/:id/line-pricing', tenantAdminOrSuperAdmin, require('../controllers/warehouseLinePricing.controller'));

router.get('/:id/last-sales', tenantAdminOrSuperAdmin, require('../controllers/warehouseLastSales.controller'));

router.get('/:id/history', tenantAdminOrSuperAdmin, require('../controllers/warehouseHistory.controller'));

router.post('/transfer', tenantAdminOrSuperAdmin, c.transferStock);

// Aggregate stock across all warehouses (warehouse-analysis reporting).
// Registered before '/:id' so the literal 'stock' segment isn't read as an id.
router.get('/stock/all', tenantUserOnly, c.getAllWarehouseStock);

// Latest known buy price for a stock line (receipt → batch → standard).
// Registered before '/:id' so the literal 'last-cost' segment isn't read as an id.
router.get('/last-cost', tenantAdminOrSuperAdmin, c.getLastCost);

// Shops & Locations list: registers + staff count per location.
// Registered before '/:id' so the literal segment isn't read as an id.
router.get('/locations-summary', tenantAdminOrSuperAdmin, require('../controllers/locationSummary.controller'));

// Tenant-level warehouse settings.
// Registered before '/:id' so the literal 'settings' segment isn't read as an id.
router.route('/settings')
  .get(tenantAdminOrSuperAdmin, c.getWarehouseSettings)
  .patch(tenantAdminOrSuperAdmin, c.updateWarehouseSettings);

router.route('/')
  .get(tenantUserOnly, c.getWarehouses)
  // A 'store' takes a shop slot (₦12k add-on), any other type a plain
  // warehouse slot (₦20k add-on) — services/locationBilling.service.js.
  .post(
    tenantAdminOrSuperAdmin,
    require('../middleware/plan.middleware').checkWarehouseLimit,
    c.createWarehouse
  );

router.route('/:id')
  .get(tenantAdminOrSuperAdmin, c.getWarehouseById)
  .patch(tenantAdminOrSuperAdmin, require('../middleware/plan.middleware').checkLocationTypeChange, c.updateWarehouse)
  .delete(tenantAdminOrSuperAdmin, c.deleteWarehouse);

router.get('/:id/stock', tenantAdminOrSuperAdmin, c.getWarehouseStock);
router.get('/:id/batches', tenantAdminOrSuperAdmin, c.getWarehouseBatches);
router.get('/:id/movements', tenantAdminOrSuperAdmin, c.getWarehouseMovements);
router.post('/movements/:movementId/return', tenantAdminOrSuperAdmin, c.returnTransferFromMovement);
router.post('/:id/stock/adjust', tenantAdminOrSuperAdmin, c.adjustWarehouseStock);
router.patch('/:id/managers', tenantAdminOrSuperAdmin, c.setWarehouseManagers);

module.exports = router;
