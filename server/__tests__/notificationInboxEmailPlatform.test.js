// Notification upgrades (2026-12-15): PATCH /:id/unread, read-state filter,
// account-wide unreadCount that no filter can change, the opt-in email digest
// for stock/expiry, and platform-admin switches (approvals/newTenants/system,
// urgent always on). No database: models are fakes or mocked statics.

const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const {
  createInboxService,
  parseOptions,
} = require('../services/tenantNotifications.service');
const recipients = require('../services/tenantNotificationRecipients');
const { deliverInsights } = require('../services/tenantNotificationDelivery');
const { sendInsightDigests, buildDigest } = require('../services/tenantNotificationEmail');
const selfAccount = require('../services/selfAccount.service');
const User = require('../models/User');

const oid = () => new mongoose.Types.ObjectId();
const tenantUser = { _id: 'user', tenant: 'tenant', role: 'tenant_admin', status: 'active' };
const platformAdmin = { _id: 'admin', tenant: null, role: 'super_admin', status: 'active' };

function fakeModel({ rows = [], updated = null, existing = null } = {}) {
  const calls = { counts: [], finds: [], updates: [], findOnes: [] };
  const cursor = { sort() { return this; }, skip() { return this; }, limit() { return this; }, select() { return this; }, lean: async () => rows };
  return {
    calls,
    find(q) { calls.finds.push(q); return cursor; },
    async countDocuments(q) { calls.counts.push(q); return 7; },
    async findOneAndUpdate(q, u) { calls.updates.push([q, u]); return updated; },
    findOne(q) { calls.findOnes.push(q); return { select() { return this; }, lean: async () => existing }; },
  };
}
const service = (model) => createInboxService(model, () => new Date('2026-12-15T10:00:00Z'), async () => {});

// ── Inbox ────────────────────────────────────────────────────────────────────

test('PATCH /:id/unread is scoped like /:id/read: another user\'s or tenant\'s row is a 404', async () => {
  const model = fakeModel();
  await assert.rejects(service(model).markUnread({ user: tenantUser, params: { id: 'ffffffffffffffffffffffff' }, query: {} }), { statusCode: 404 });
  const [filter, update] = model.calls.updates[0];
  assert.equal(filter.recipient, 'user');
  assert.equal(filter.tenant, 'tenant');
  assert.equal(filter._id, 'ffffffffffffffffffffffff');
  assert.equal(filter.isRead, true);
  assert.ok(filter.type.$in.length, 'type scope applies');
  assert.deepEqual(update, { $set: { isRead: false }, $unset: { readAt: 1 } });
  assert.equal(model.calls.findOnes[0].recipient, 'user');
  await assert.rejects(service(model).markUnread({ user: tenantUser, params: { id: 'nope' } }), { statusCode: 400 });
});

test('PATCH /:id/unread flips an own read row and is idempotent on an unread one', async () => {
  const row = { _id: 'a'.repeat(24), type: 'low_stock_alert', title: 'Low', isRead: false, createdAt: new Date(), metadata: {} };
  let r = await service(fakeModel({ updated: row })).markUnread({ user: tenantUser, params: { id: 'a'.repeat(24) } });
  assert.equal(r.isRead, false);
  r = await service(fakeModel({ updated: null, existing: row })).markUnread({ user: tenantUser, params: { id: 'a'.repeat(24) } });
  assert.equal(r.isRead, false);
});

test('unreadCount ignores every filter (category, timeframe, read state, search); matching count follows them', async () => {
  const model = fakeModel();
  const result = await service(model).list({
    user: tenantUser,
    query: { category: 'stock', state: 'read', search: 'gin', startDate: '2026-12-01', endDate: '2026-12-10' },
  });
  const accountWide = model.calls.counts[1];
  assert.equal(accountWide.isRead, false);
  assert.equal(accountWide.createdAt, undefined, 'timeframe does not narrow the bell count');
  assert.ok(accountWide.type.$in.includes('product_performance'), 'category does not narrow it');
  assert.equal(accountWide.$and.length, 2, 'no search/date clauses leaked into the shared scope');
  assert.equal(model.calls.finds[0].isRead, true, 'state=read lists read rows only');
  assert.ok(model.calls.finds[0].createdAt, 'the list itself is narrowed by the timeframe');
  assert.equal(result.unreadCount, 7);
  assert.equal(result.matchingUnreadCount, 0, 'read-only view has no unread matches');
});

test('expiry timeframe no longer mutates the shared scope used for unreadCount', async () => {
  const model = fakeModel();
  await service(model).list({ user: tenantUser, query: { category: 'expiry', startDate: '2026-12-01', endDate: '2026-12-14' } });
  assert.equal(model.calls.counts[1].$and.length, 2);
  assert.ok(model.calls.counts[0].$and.length > 2, 'the list query still carries the expiry date clause');
});

test('read-state filter validation and platform categories for platform admins', async () => {
  assert.equal(parseOptions({ state: 'unread' }).unreadOnly, true);
  assert.equal(parseOptions({ state: 'read' }).readOnly, true);
  for (const q of [{ state: 'seen' }, { state: ['read'] }, { state: 'read', unreadOnly: 'true' }]) {
    assert.throws(() => parseOptions(q), { statusCode: 400 }, JSON.stringify(q));
  }
  const model = fakeModel();
  await service(model).list({ user: platformAdmin, query: { category: 'approvals' } });
  assert.deepEqual(model.calls.finds[0].type.$in.sort(), ['new_product_pending', 'new_review_pending']);
  assert.equal(model.calls.finds[0].recipient, 'admin');
  // a tenant user asking for a platform category gets an empty type list, never platform rows
  const tenantModel = fakeModel();
  await service(tenantModel).list({ user: tenantUser, query: { category: 'approvals' } });
  assert.deepEqual(tenantModel.calls.finds[0].type.$in, []);
});

// ── Platform switches ────────────────────────────────────────────────────────

test('platform switches: approvals/newTenants/system mute in-app; urgent notices always arrive', () => {
  const off = { ...platformAdmin, notificationPreferences: { approvals: { inApp: false }, system: { inApp: false }, newTenants: { inApp: false } } };
  assert.equal(recipients.wantsInApp(off, 'new_product_pending', 'high'), false);
  assert.equal(recipients.wantsInApp(off, 'new_tenant_registration'), false);
  assert.equal(recipients.wantsInApp(off, 'general', 'high'), false);
  assert.equal(recipients.wantsInApp(off, 'system_alert', 'urgent'), true, 'critical stays on');
  assert.equal(recipients.wantsInApp(platformAdmin, 'new_product_pending'), true, 'absent = on');
  assert.deepEqual(recipients.filterPlatformRecipients([off, platformAdmin], 'new_review_pending').map((u) => u._id), ['admin']);
});

test('pending-review notice skips super admins who switched approvals off', async (t) => {
  const Notification = require('../models/Notification');
  const Review = { findById: () => ({ populate() { return this; }, lean: async () => ({ _id: oid(), rating: 5, product: { _id: oid(), name: 'Gin' }, user: { firstName: 'Ada' } }) }) };
  t.mock.method(mongoose, 'model', (name) => (name === 'Review' ? Review : mongoose.models[name]));
  const on = { _id: oid(), role: 'super_admin' };
  const off = { _id: oid(), role: 'super_admin', notificationPreferences: { approvals: { inApp: false } } };
  t.mock.method(User, 'find', () => ({ select() { return this; }, lean: async () => [on, off] }));
  const inserted = [];
  t.mock.method(Notification, 'insertMany', async (rows) => { inserted.push(...rows); return rows; });
  await require('../services/notification.service').sendNewReviewPendingNotification('r1');
  assert.deepEqual(inserted.map((r) => String(r.recipient)), [String(on._id)]);
});

test('occasion-request staff notice honours the system switch of platform admins only', async (t) => {
  const Notification = require('../models/Notification');
  const off = { _id: oid(), tenant: null, notificationPreferences: { system: { inApp: false } } };
  const on = { _id: oid(), tenant: null };
  t.mock.method(User, 'find', () => ({ select() { return this; }, limit() { return this; }, lean: async () => [off, on] }));
  const inserted = [];
  t.mock.method(Notification, 'insertMany', async (rows) => { inserted.push(...rows); return rows; });
  await require('../services/occasionRequests/delivery').notifyStaff({ _id: oid(), reference: 'OCC-1' });
  assert.deepEqual(inserted.map((r) => String(r.recipient)), [String(on._id)]);
});

test('preferences: platform categories available only to super_admin/admin without a tenant; email only for stock/expiry', async (t) => {
  t.mock.method(User, 'findOneAndUpdate', () => ({ populate() { return this; }, select() { return this; }, lean: async () => ({
    notificationPreferences: { stock: { email: true }, approvals: { inApp: false } },
  }) }));
  const asAdmin = await selfAccount.updateOwnPreferences({ _id: oid(), role: 'super_admin', tenant: null }, { notifications: { approvals: { inApp: false } } });
  const byKey = Object.fromEntries(asAdmin.notificationCategories.map((c) => [c.key, c]));
  assert.equal(byKey.approvals.available, true);
  assert.equal(byKey.system.available, true);
  assert.equal(byKey.stock.available, false);
  assert.match(byKey.system.description, /always arrive/i);
  assert.deepEqual(byKey.stock.channels, ['inApp', 'email']);
  assert.deepEqual(byKey.approvals.channels, ['inApp']);
  assert.equal(asAdmin.notificationPreferences.stock.email, true);
  const asTenant = await selfAccount.updateOwnPreferences({ _id: oid(), role: 'tenant_owner', tenant: oid() }, { notifications: { stock: { email: true } } });
  assert.equal(asTenant.notificationCategories.find((c) => c.key === 'approvals').available, false);
});

// ── Email digest ─────────────────────────────────────────────────────────────

const draft = (identity, type = 'low_stock_alert') => ({ type, identity, title: `Low ${identity}`, message: 'm', priority: 'normal', metadata: {} });

test('digest: one email per opted-in, verified user, only for notices this run inserted', async (t) => {
  t.mock.method(console, 'error', () => {});
  const tenant = oid();
  const optedIn = { _id: oid(), role: 'tenant_owner', tenant, email: 'a@shop.test', isEmailVerified: true, status: 'active', notificationPreferences: { stock: { email: true } } };
  const notOpted = { _id: oid(), role: 'tenant_owner', tenant, email: 'b@shop.test', isEmailVerified: true, status: 'active' };
  const unverified = { _id: oid(), role: 'tenant_owner', tenant, email: 'c@shop.test', isEmailVerified: false, notificationPreferences: { stock: { email: true } } };
  // ops order: draft k1 × 3 recipients, draft k2 × 3 → inserted: k1/optedIn (0), k2/optedIn (3), k1/unverified (2)
  const model = { bulkWrite: async () => ({ upsertedIds: { 0: 'x', 3: 'y', 2: 'z' } }) };
  const sent = [];
  const result = await deliverInsights(tenant, [draft('k1'), draft('k2')], [optedIn, notOpted, unverified], new Date(), model, {
    email: true, sendEmail: async (mail) => { sent.push(mail); return { success: true }; },
  });
  assert.equal(result.delivered, 6);
  assert.equal(sent.length, 1, 'one digest, not one per alert; unverified and not-opted users get none');
  assert.equal(sent[0].to, 'a@shop.test');
  assert.match(sent[0].text, /Low k1/);
  assert.match(sent[0].text, /Low k2/);
  assert.equal(result.emailed, 1);
});

test('digest: nothing is sent without options.email (inbox page loads) or for refreshed notices', async () => {
  const tenant = oid();
  const optedIn = { _id: oid(), role: 'tenant_owner', tenant, email: 'a@shop.test', isEmailVerified: true, notificationPreferences: { stock: { email: true } } };
  const sent = [];
  const sendEmail = async (m) => { sent.push(m); return { success: true }; };
  await deliverInsights(tenant, [draft('k1')], [optedIn], new Date(), { bulkWrite: async () => ({ upsertedIds: { 0: 'x' } }) }, { sendEmail });
  await deliverInsights(tenant, [draft('k1')], [optedIn], new Date(), { bulkWrite: async () => ({ upsertedIds: {} }) }, { email: true, sendEmail });
  assert.equal(sent.length, 0);
});

test('digest: email only for stock/expiry; muting in-app also stops its email', async () => {
  const tenant = oid();
  const u = { _id: oid(), role: 'tenant_owner', tenant, email: 'a@shop.test', isEmailVerified: true,
    notificationPreferences: { stock: { email: true, inApp: false }, performance: { email: true }, expiry: { email: true } } };
  const sent = [];
  await deliverInsights(tenant, [draft('s'), draft('p', 'product_performance'), draft('e', 'batch_expiry_alert')], [u], new Date(),
    { bulkWrite: async () => ({ upsertedIds: { 0: 'a', 1: 'b' } }) },
    { email: true, sendEmail: async (m) => { sent.push(m); return { success: true }; } });
  assert.equal(sent.length, 1);
  assert.match(sent[0].text, /Low e/);
  assert.doesNotMatch(sent[0].text, /Low p|Low s/);
});

test('digest: sendEmail {success:false} or a throw is logged, never thrown', async (t) => {
  const errors = t.mock.method(console, 'error', () => {});
  const u = (email) => ({ _id: oid(), email, isEmailVerified: true, status: 'active' });
  const out = await sendInsightDigests('t1', [
    { recipient: u('a@x.test'), drafts: [draft('a')] },
    { recipient: u('b@x.test'), drafts: [draft('b')] },
  ], { sendEmail: async ({ to }) => { if (to.startsWith('a')) return { success: false, error: 'transport' }; throw new Error('boom'); } });
  assert.deepEqual(out, { emailed: 0, failed: 2, skipped: 0 });
  assert.equal(errors.mock.callCount(), 2);
});

test('digest content escapes HTML and links settings only for an https ADMIN_URL', () => {
  const prev = process.env.ADMIN_URL;
  process.env.ADMIN_URL = 'https://core.example.test/';
  const d = buildDigest({ firstName: 'Ada' }, [{ ...draft('x'), title: '<script>x</script>' }]);
  assert.doesNotMatch(d.html, /<script>/);
  assert.match(d.text, /https:\/\/core\.example\.test\/profile\/notifications/);
  process.env.ADMIN_URL = 'javascript:alert(1)';
  assert.doesNotMatch(buildDigest({}, [draft('y')]).html, /javascript:/);
  if (prev === undefined) delete process.env.ADMIN_URL; else process.env.ADMIN_URL = prev;
});

test('scheduled product scan asks for the digest; a per-user (inbox) scan never does', async () => {
  const { scanTenantProducts } = require('../jobs/tenantProductInsights.job');
  const calls = [];
  let pages = 0;
  const deps = {
    recipients: async () => [{ _id: 'u', role: 'tenant_owner', tenant: 't' }],
    page: async () => (pages++ % 2 === 0 ? [{ _id: 'p', status: 'active', product: { name: 'Gin' } }] : []),
    stock: async () => new Map(),
    sales: async () => new Map(),
    deliver: async (...args) => { calls.push(args[5]); return { delivered: 0 }; },
    resolve: async () => ({}),
  };
  await scanTenantProducts('t', { email: true }, deps);
  await scanTenantProducts('t', { email: true, recipientId: 'u' }, deps);
  await scanTenantProducts('t', {}, deps);
  assert.deepEqual(calls.map((o) => o.email), [true, false, false]);
});
