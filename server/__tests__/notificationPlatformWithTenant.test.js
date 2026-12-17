// Owner decision 2026-12-15, option (a): a super_admin/admin that HAS a tenant
// is still a platform admin: it sees (and can mute) platform notices, and as
// that tenant's admin it also gets every tenant category, scoped to its OWN
// tenant. Inbox query, settings availability and senders must agree.
// No database: models are fakes or mocked statics.

const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const { createInboxService, inboxScope } = require('../services/tenantNotifications.service');
const recipients = require('../services/tenantNotificationRecipients');
const selfAccount = require('../services/selfAccount.service');
const User = require('../models/User');

const oid = () => new mongoose.Types.ObjectId();
const NOW = new Date('2026-12-15T10:00:00Z');
const tenant = String(oid());
const ownerWithTenant = { _id: 'owner', tenant, role: 'super_admin', status: 'active' };

const tenantTypes = Object.values(recipients.CATEGORIES).flat();

test('allowedTypes: platform admins with a tenant get platform AND tenant types', () => {
  for (const role of ['super_admin', 'admin']) {
    const types = recipients.allowedTypes({ role, tenant });
    for (const t of [...recipients.PLATFORM_TYPES, ...tenantTypes]) assert.ok(types.includes(t), `${role}: ${t}`);
  }
  // Unchanged: without a tenant, platform types only; tenant roles never get platform types.
  assert.deepEqual(recipients.allowedTypes({ role: 'super_admin', tenant: null }), recipients.PLATFORM_TYPES);
  assert.ok(!recipients.allowedTypes({ role: 'tenant_admin', tenant }).includes('new_product_pending'));
  assert.deepEqual(recipients.allowedTypes({ role: 'customer', tenant: null }), []);
});

test('inboxScope: platform notices account-wide, tenant notices only from the own (JWT) tenant', () => {
  const otherTenant = { _id: oid() };
  const scope = inboxScope({ user: ownerWithTenant, tenant: otherTenant }, NOW);
  assert.equal(scope.recipient, 'owner');
  assert.equal(scope.tenant, undefined, 'no top-level tenant filter, or platform notices would vanish');
  assert.ok(scope.type.$in.includes('new_product_pending'));
  assert.ok(scope.type.$in.includes('low_stock_alert'));
  const split = scope.$and.find((c) => c.$or?.some((o) => o.type));
  assert.deepEqual(split, {
    $or: [{ type: { $in: recipients.PLATFORM_TYPES } }, { tenant }],
  }, 'a client-selected tenant never widens the scope');

  // Without a tenant: unchanged (no split, no tenant filter).
  const plain = inboxScope({ user: { ...ownerWithTenant, tenant: null } }, NOW);
  assert.equal(plain.$and.length, 2);
  assert.deepEqual(plain.type.$in, recipients.PLATFORM_TYPES);
  // Tenant users: unchanged (top-level tenant filter).
  assert.equal(inboxScope({ user: { _id: 'u', tenant, role: 'tenant_admin', status: 'active' } }, NOW).tenant, tenant);
});

test('inbox list for a super_admin with a tenant uses that scope for rows and unreadCount', async () => {
  const calls = { finds: [], counts: [] };
  const cursor = { sort() { return this; }, skip() { return this; }, limit() { return this; }, select() { return this; }, lean: async () => [] };
  const model = { find(q) { calls.finds.push(q); return cursor; }, async countDocuments(q) { calls.counts.push(q); return 0; } };
  const service = createInboxService(model, () => NOW, async () => {});
  await service.list({ user: ownerWithTenant, query: { category: 'approvals' } });
  assert.deepEqual(calls.finds[0].type.$in, ['new_product_pending', 'new_review_pending']);
  assert.equal(calls.finds[0].recipient, 'owner');
  for (const q of [calls.finds[0], ...calls.counts])
    assert.ok(q.$and.some((c) => c.$or?.[1]?.tenant === tenant), 'own-tenant split applies to every query');
});

test('mark read/unread for a super_admin with a tenant keeps the own-tenant split', async () => {
  const updates = [];
  const model = {
    async findOneAndUpdate(q) { updates.push(q); return null; },
    findOne() { return { select() { return this; }, lean: async () => null }; },
  };
  const service = createInboxService(model, () => NOW, async () => {});
  await assert.rejects(service.markUnread({ user: ownerWithTenant, params: { id: 'f'.repeat(24) } }), { statusCode: 404 });
  assert.equal(updates[0].recipient, 'owner');
  assert.ok(updates[0].$and.some((c) => c.$or?.[1]?.tenant === tenant));
});

test('settings: a super_admin with a tenant can switch platform AND business categories', async (t) => {
  t.mock.method(User, 'findOneAndUpdate', () => ({ populate() { return this; }, select() { return this; }, lean: async () => ({}) }));
  const out = await selfAccount.updateOwnPreferences({ _id: oid(), role: 'super_admin', tenant: oid() }, { notifications: { approvals: { inApp: false } } });
  const byKey = Object.fromEntries(out.notificationCategories.map((c) => [c.key, c]));
  for (const key of ['approvals', 'newTenants', 'system', 'stock', 'expiry', 'products']) assert.equal(byKey[key].available, true, key);
});

test('senders: tenant notices include a platform admin attached to that tenant', async (t) => {
  let filter;
  t.mock.method(User, 'find', (q) => { filter = q; return { select() { return this; }, lean: async () => [] }; });
  await recipients.getTenantRecipients(tenant);
  assert.equal(filter.tenant, tenant, 'only users of that tenant');
  for (const role of ['tenant_owner', 'tenant_admin', 'tenant_staff', 'super_admin', 'admin']) assert.ok(filter.role.$in.includes(role), role);
  assert.ok(!filter.role.$in.includes('customer'));
});

test('senders: occasion-request notice honours the system switch of EVERY platform admin, tenant or not', async (t) => {
  const Notification = require('../models/Notification');
  const offWithTenant = { _id: oid(), tenant: oid(), role: 'super_admin', notificationPreferences: { system: { inApp: false } } };
  const onWithTenant = { _id: oid(), tenant: oid(), role: 'super_admin' };
  const onPlain = { _id: oid(), tenant: null, role: 'admin' };
  t.mock.method(User, 'find', () => ({ select() { return this; }, limit() { return this; }, lean: async () => [offWithTenant, onWithTenant, onPlain] }));
  const inserted = [];
  t.mock.method(Notification, 'insertMany', async (rows) => { inserted.push(...rows); return rows; });
  await require('../services/occasionRequests/delivery').notifyStaff({ _id: oid(), reference: 'OCC-2' });
  assert.deepEqual(inserted.map((r) => String(r.recipient)).sort(), [String(onWithTenant._id), String(onPlain._id)].sort());
  // And what was inserted is visible in that admin's inbox (type is allowed).
  assert.ok(recipients.allowedTypes(onWithTenant).includes(inserted[0].type));
});

test('senders: pending-product notices for a super_admin with a tenant are visible types', () => {
  // getSuperAdmins ignores tenant; every type it sends must now be in allowedTypes.
  for (const type of ['new_product_pending', 'new_review_pending', 'system_alert', 'general'])
    assert.ok(recipients.allowedTypes(ownerWithTenant).includes(type), type);
});
