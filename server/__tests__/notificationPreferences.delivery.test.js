// In-app notification switches (User.notificationPreferences, set through
// PATCH /api/users/preferences) are honoured where tenant inbox rows are
// created: tenantNotificationDelivery.deliverInsights (stock, expiry,
// performance, suggestions) and notification.service product decisions.

const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const { wantsInApp, getTenantRecipients } = require('../services/tenantNotificationRecipients');
const { deliverInsights } = require('../services/tenantNotificationDelivery');
const User = require('../models/User');

const oid = () => new mongoose.Types.ObjectId();

test('wantsInApp: absent preference = on; inApp:false mutes only its category', () => {
  const owner = { role: 'tenant_owner', tenant: oid() };
  assert.equal(wantsInApp(owner, 'low_stock_alert'), true);
  const muted = { ...owner, notificationPreferences: { stock: { inApp: false } } };
  assert.equal(wantsInApp(muted, 'low_stock_alert'), false);
  assert.equal(wantsInApp(muted, 'batch_expiry_alert'), true);
  assert.equal(wantsInApp(muted, 'system_alert'), true, 'uncategorised types are never muted');
});

test('deliverInsights skips recipients who muted the category', async () => {
  const tenant = oid();
  const ops = [];
  const model = { bulkWrite: async (operations) => { ops.push(...operations); } };
  const on = { _id: oid(), role: 'tenant_owner', tenant };
  const off = { _id: oid(), role: 'tenant_owner', tenant, notificationPreferences: { stock: { inApp: false } } };
  const draft = { type: 'low_stock_alert', identity: 'k', title: 't', message: 'm', priority: 'normal', metadata: {} };
  const { delivered } = await deliverInsights(tenant, [draft], [on, off], new Date(), model);
  assert.equal(delivered, 1);
  assert.deepEqual(ops.map((o) => String(o.updateOne.filter.recipient)), [String(on._id)]);
});

test('getTenantRecipients loads notificationPreferences so delivery can honour them', async (t) => {
  let selected = '';
  t.mock.method(User, 'find', () => ({
    select(fields) { selected = fields; return this; },
    lean: async () => [],
  }));
  await getTenantRecipients(oid());
  assert.match(selected, /notificationPreferences/);
});

test('product decision notifications skip recipients who muted products', async (t) => {
  const Notification = require('../models/Notification');
  const tenant = oid();
  const on = { _id: oid(), role: 'tenant_owner', tenant };
  const off = { _id: oid(), role: 'tenant_owner', tenant, notificationPreferences: { products: { inApp: false } } };
  t.mock.method(User, 'find', () => ({ select() { return this; }, lean: async () => [on, off] }));
  const inserted = [];
  t.mock.method(Notification, 'insertMany', async (rows) => { inserted.push(...rows); return rows; });
  const notificationService = require('../services/notification.service');
  const product = { _id: oid(), name: 'Gin', submittingTenant: tenant };
  const result = await notificationService.sendProductApprovedNotification(product._id, oid(), product);
  assert.equal(result.success, true, result.error);
  assert.deepEqual(inserted.map((r) => String(r.recipient)), [String(on._id)]);
});
