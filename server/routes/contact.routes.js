// routes/contact.routes.js
const express = require('express');
const router = express.Router();
const c = require('../controllers/contact.controller');
const { ForbiddenError } = require('../utils/errors');
const { protect, authorize, attachTenant, tenantAdminOrSuperAdmin } = require('../middleware/auth.middleware');

router.use(protect);

const platform = require('../controllers/platformContact.controller');
const platformOnly = authorize('super_admin', 'admin');
router.use('/', function platformDirectory(req, res, next) {
  if (req.path !== '/' || req.query.scope !== 'platform') return next();
  const action = { GET: platform.list, POST: platform.create }[req.method];
  if (!action) return res.sendStatus(405);
  res.set('Cache-Control', 'private, no-store');
  return platformOnly(req, res, () => action(req, res, next));
});
const platformRoutes = express.Router();
platformRoutes.use(platformOnly, (req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});
platformRoutes.get('/:id', platform.detail);
platformRoutes.patch('/:id', platform.update);
platformRoutes.get('/:id/orders', platform.orders);
platformRoutes.get('/:id/spending', platform.spending);
platformRoutes.get('/:id/wallet', platform.wallet);
platformRoutes.get('/:id/loyalty', platform.loyalty);
platformRoutes.use((req, res) => res.sendStatus(404));
router.use('/platform', platformRoutes);

router.use(attachTenant, (req, res, next) => {
  if (!req.tenant) throw new ForbiddenError('Tenant context required for this operation');
  next();
});
// Contacts are the CRM surface: Basic CRM is Growth+, Advanced CRM is
// Enterprise/Venue. ANY tier suffices — gating on crm_basic alone would refuse
// Enterprise and Venue tenants, whose comparison row says Basic CRM is false
// only because they hold the advanced one instead.
router.use(
  require('../middleware/plan.middleware').requireCapability('crm_basic', 'crm_advanced')
);

router.route('/')
  .get(tenantAdminOrSuperAdmin, c.listContacts)
  .post(tenantAdminOrSuperAdmin, c.createContact);

// :source picks the model ('instore' = POSCustomer, 'ecommerce' = User customer).
router.route('/:source/:id')
  .get(tenantAdminOrSuperAdmin, c.getContact)
  .patch(tenantAdminOrSuperAdmin, c.updateContact)
  .delete(tenantAdminOrSuperAdmin, c.deleteContact);

router.get('/:source/:id/orders', tenantAdminOrSuperAdmin, c.listContactOrders);
router.get('/:source/:id/spending', tenantAdminOrSuperAdmin, c.getContactSpending);

// Wallet (stored value / store credit): read the ledger + balance, then admin
// top-up / adjust. Mutations are atomic and never overdraw — see the controller.
router.get('/:source/:id/wallet', tenantAdminOrSuperAdmin, c.getContactWallet);
router.post('/:source/:id/wallet/topup', tenantAdminOrSuperAdmin, c.topUpWallet);
router.post('/:source/:id/wallet/adjust', tenantAdminOrSuperAdmin, c.adjustWallet);

// Loyalty points (in-store only): read the ledger + balance, then admin award /
// adjust. Mutations are atomic and never overdraw — see the controller.
router.get('/:source/:id/loyalty', tenantAdminOrSuperAdmin, c.getContactLoyalty);
router.post('/:source/:id/loyalty/award', tenantAdminOrSuperAdmin, c.awardLoyalty);
router.post('/:source/:id/loyalty/adjust', tenantAdminOrSuperAdmin, c.adjustLoyalty);

module.exports = router;
