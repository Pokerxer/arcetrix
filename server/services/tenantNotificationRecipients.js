const {
  effectivePermissions,
  loadCustomPermissions,
} = require('./effectivePermissions.service');
const CATEGORIES = {
  stock: ['low_stock_alert'],
  performance: ['product_performance'],
  suggestions: ['product_suggestion'],
  products: ['product_approved', 'product_rejected'],
  expiry: ['batch_expiry_alert'],
};
const PLATFORM_TYPES = [
  'new_product_pending',
  'new_review_pending',
  'new_tenant_registration',
  'system_alert',
  'general',
];
// Platform-admin switches (super_admin/admin, with or without a tenant). Same storage
// as the tenant categories: User.notificationPreferences.<key>.inApp.
const PLATFORM_CATEGORIES = {
  approvals: ['new_product_pending', 'new_review_pending'],
  newTenants: ['new_tenant_registration'],
  system: ['system_alert', 'general'],
};
// Every category a switch or inbox filter can name.
const ALL_CATEGORIES = { ...CATEGORIES, ...PLATFORM_CATEGORIES };
// Opt-in email digest exists only for these (absent = off).
const EMAIL_CATEGORIES = ['stock', 'expiry'];
const categoryOf = (type) =>
  Object.keys(ALL_CATEGORIES).find((key) => ALL_CATEGORIES[key].includes(type));
// super_admin/admin are platform admins whether or not a tenant is attached
// (owner decision 2026-12-15, option a). One attached to a tenant is treated
// as that tenant's admin: it also gets every tenant category, scoped to that
// tenant only (inboxScope) and delivered by getTenantRecipients.
const PLATFORM_ROLES = ['super_admin', 'admin'];
const isPlatformAdmin = (user) => PLATFORM_ROLES.includes(user?.role);
function allowedTypes(user) {
  if (isPlatformAdmin(user))
    return user.tenant
      ? [...PLATFORM_TYPES, ...Object.values(CATEGORIES).flat()]
      : PLATFORM_TYPES;
  if (
    !user.tenant &&
    !['tenant_owner', 'tenant_admin', 'tenant_staff'].includes(user.role)
  )
    return [];
  if (['tenant_owner', 'tenant_admin'].includes(user.role))
    return Object.values(CATEGORIES).flat();
  if (user.role !== 'tenant_staff') return [];
  const p = effectivePermissions(user);
  return [
    ...(p.includes('inventory:read')
      ? [...CATEGORIES.stock, ...CATEGORIES.expiry]
      : []),
    ...(p.includes('reports:read')
      ? [...CATEGORIES.performance, ...CATEGORIES.suggestions]
      : []),
    ...(p.includes('subproducts:read') ? CATEGORIES.products : []),
  ];
}
// User-set in-app switch (User.notificationPreferences, PATCH
// /api/users/preferences). Absent = on; only an explicit false mutes, and only
// for the category the type belongs to. Not an access rule — allowedTypes is.
// Urgent notices (security / critical) ignore the switch: they are always on.
function wantsInApp(user, type, priority) {
  if (priority === 'urgent') return true;
  const category = categoryOf(type);
  if (!category) return true;
  return user?.notificationPreferences?.[category]?.inApp !== false;
}
// Email is opt-in: only an explicit true, only for EMAIL_CATEGORIES.
function wantsEmail(user, type) {
  const category = categoryOf(type);
  if (!category || !EMAIL_CATEGORIES.includes(category)) return false;
  return user?.notificationPreferences?.[category]?.email === true;
}
// Platform admins who still want this type in-app (approval / system call sites).
function filterPlatformRecipients(users, type, priority) {
  return (users || []).filter((u) => wantsInApp(u, type, priority));
}
async function getTenantRecipients(tenantId, recipientId) {
  const User = require('../models/User');
  const users = await User.find({
    tenant: tenantId,
    ...(recipientId ? { _id: recipientId } : {}),
    status: 'active',
    // A platform admin attached to this tenant counts as its admin (option a).
    role: { $in: ['tenant_owner', 'tenant_admin', 'tenant_staff', ...PLATFORM_ROLES] },
  })
    .select('_id role tenant customRole notificationPreferences email firstName isEmailVerified status')
    .lean();
  for (const user of users)
    user.customPermissions = await loadCustomPermissions(user);
  return users;
}
module.exports = {
  CATEGORIES,
  PLATFORM_CATEGORIES,
  PLATFORM_TYPES,
  ALL_CATEGORIES,
  EMAIL_CATEGORIES,
  categoryOf,
  allowedTypes,
  isPlatformAdmin,
  getTenantRecipients,
  wantsInApp,
  wantsEmail,
  filterPlatformRecipients,
};
