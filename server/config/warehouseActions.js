module.exports = Object.freeze({
  'stock:view': 'View stock',
  'stock:adjust': 'Adjust stock',
  // Purchases (owner decision 2026-12-03): staff VIEW + RECEIVE only, for POs
  // delivering to this location (services/purchaseAccess.js). Create/approve
  // stay owner/admin and are not grantable.
  'purchase:view': 'View purchase orders delivering here',
  'purchase:receive': 'Receive purchases delivering here',
  'transfer:view': 'View transfers',
  'transfer:create': 'Create transfers',
  'transfer:dispatch': 'Dispatch transfers',
  'transfer:receive': 'Receive transfers',
  // Location-scoped POS actions. Deliberately NOT `pos:*`: those keys are the
  // role-level POS permissions checked by requirePOSPermission. A cashier
  // needs both — `pos:sell` (what they may do) and `location:pos_sell` (where).
  'location:pos_sell': 'Sell on POS registers at this location',
  'location:pos_manage': 'Open, close and run cash on POS registers at this location',
  'location:sales_view': 'View POS sales at this location',
});
