'use strict';
// Branch readiness checks (D1 + 05 §1 fail-closed + 06 C7-05) and branch state.
// A branch is a POS shop in tenant.posSettings.shops[] — never 'retail' in v1.
const { isPaymentProviderConfigured } = require('./providerReadiness');

const OPEN_ACTIONS = ['location:pos_sell', 'location:pos_manage'];

const hasAddress = (a) => !!(a && a.line1 && a.city && a.state);

/**
 * Pure: → [{key, ok, label, detail}] in display order.
 * @param {object} p { vendorEnabled, shop, branch, hasStaffGrant, providerReady, eligibleVariantCount }
 */
function computeBranchChecks(p) {
  const { shop, branch } = p;
  const check = (key, ok, label, failDetail, okDetail = '') => ({ key, ok: !!ok, label, detail: ok ? okDetail : failDetail });
  return [
    check('vendor_enabled', p.vendorEnabled, 'Vendor switched on for pickup',
      p.tenantActive === false
        ? 'This vendor account is not active (not approved or subscription lapsed). Pickup stays off until it is.'
        : 'Switch the vendor on first. Enabling a vendor does not enable any branch.'),
    check('pos_shop', shop && shop.active !== false, 'Active named POS shop',
      'This POS shop is missing or inactive.'),
    check('warehouse', shop && shop.warehouse, 'Shop is bound to a stock location',
      'Bind a warehouse to this POS shop so pickup stock can be held.'),
    check('address_verified', hasAddress(branch?.address) && branch?.addressVerifiedAt, 'Pickup address verified',
      hasAddress(branch?.address) ? 'Address saved but not verified by a platform admin.' : 'Add the pickup address (street, city, state).'),
    check('hours', Array.isArray(branch?.hours) && branch.hours.length > 0, 'Opening hours set',
      'Add the branch opening hours.'),
    check('staff_access', p.hasStaffGrant, 'Explicit POS location access on this shop',
      'Give at least one staff member or role a location:pos_sell or location:pos_manage grant on this shop.'),
    check('payment_provider', p.providerReady, 'Payment provider configured (test mode)',
      'Pickup payments are not configured on the server.'),
    check('eligible_variant', p.eligibleVariantCount > 0, 'At least one approved, eligible variant',
      'Approve at least one variant whose price, margin and stock checks pass.',
      `${p.eligibleVariantCount} eligible`),
  ];
}

/**
 * off | setup_needed | on
 * - vendor off → off
 * - branch enabled and every check passes → on; enabled but a check broke → setup_needed
 * - not enabled: explicitly disabled before → off; never enabled → setup_needed
 */
function branchState({ vendorEnabled, branch, checks }) {
  if (!vendorEnabled) return 'off';
  if (branch?.enabled) return checks.every((c) => c.ok) ? 'on' : 'setup_needed';
  if (branch?.disabledAt) return 'off';
  return 'setup_needed';
}

async function shopHasStaffGrant({ tenantId, shop }) {
  if (!shop?.warehouse) return false;
  const WarehouseAccessGrant = require('../../models/WarehouseAccessGrant');
  const shopId = String(shop._id);
  return !!(await WarehouseAccessGrant.exists({
    tenant: tenantId,
    warehouse: shop.warehouse._id || shop.warehouse,
    actions: { $in: OPEN_ACTIONS },
    $or: [{ registers: { $size: 0 } }, { registers: { $exists: false } }, { registers: shopId }],
  }));
}

module.exports = { computeBranchChecks, branchState, shopHasStaffGrant, isPaymentProviderConfigured, OPEN_ACTIONS };
