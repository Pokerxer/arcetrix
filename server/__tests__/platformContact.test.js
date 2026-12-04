'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const User = require('../models/User');
const Order = require('../models/Order');
const controller = require('../controllers/platformContact.controller');

const id = '507f1f77bcf86cd799439011';
const user = {
  _id: id, firstName: 'Ada', email: 'ada@example.com', status: 'active',
  platformWalletBalance: 1200, walletBalance: 9999, loyaltyPoints: 45, platformContactNotes: 'Prefers delivery',
};

function query(rows) {
  return {
    select() { return this; },
    sort() { return this; },
    skip() { return this; },
    limit() { return this; },
    lean: async () => rows,
  };
}

async function run(handler, { params = {}, body = {}, query = {} } = {}) {
  const res = { status() { return this; }, json(value) { this.body = value; } };
  await handler({ params, body, query, user: { _id: id, role: 'super_admin' } }, res, error => { throw error; });
  return res.body.data;
}

test('marketplace directory and detail only use platform customers and their own marketplace orders', async t => {
  const assertPlatformScope = filter => {
    assert.equal(filter.tenant, null);
    assert.equal(filter.role, 'customer');
  };
  t.mock.method(User, 'find', filter => { assertPlatformScope(filter); return query([user]); });
  t.mock.method(User, 'countDocuments', async filter => { assertPlatformScope(filter); return 1; });
  t.mock.method(User, 'findOne', filter => {
    assertPlatformScope(filter);
    return query(filter._id === id ? user : null);
  });
  const paid = { user: id, status: 'delivered', paymentStatus: 'paid', totalAmount: 9500 };
  const unpaid = { user: id, status: 'pending', paymentStatus: 'pending', totalAmount: 12000 };
  t.mock.method(Order, 'find', filter => {
    assert.equal(filter.tenant, null);
    assert.deepEqual(filter.$or[1], { source: 'manual', originChannel: 'whatsapp' });
    assert.deepEqual(typeof filter.user === 'string' ? [filter.user] : filter.user.$in, [id]);
    return query([paid, unpaid]);
  });

  const { contacts, pagination } = await run(controller.list, { query: { search: 'Ada' } });
  assert.equal(pagination.total, 1);
  const [contact] = contacts;
  assert.equal(contact.key, `platform:${id}`);
  assert.equal(contact.totalOrders, 2);
  assert.equal(contact.totalSpent, 9500);
  assert.equal(contact.walletBalance, 1200);
  assert.equal(contact.loyaltyPoints, 45);
  assert.deepEqual((await run(controller.detail, { params: { id } })).contact, contact);
  await assert.rejects(run(controller.detail, { params: { id: '507f1f77bcf86cd799439012' } }), { statusCode: 404 });
});

test('saving marketplace notes keeps unrelated identity fields and balances out of the update', async t => {
  t.mock.method(User, 'findOne', () => query(user));
  const update = t.mock.method(User, 'updateOne', async (filter, change) => {
    assert.equal(filter.tenant, null);
    assert.equal(filter.role, 'customer');
    assert.equal(filter._id, id);
    assert.deepEqual(change, { $set: { platformContactNotes: 'New note', updatedBy: id } });
    return { matchedCount: 1 };
  });
  t.mock.method(Order, 'find', () => query([]));
  const result = await run(controller.update, {
    params: { id }, body: { notes: ' New note ', platformWalletBalance: 99999, role: 'super_admin' },
  });
  assert.equal(update.mock.callCount(), 1);
  assert.equal(result.contact.notes, 'New note');
  assert.equal(result.contact.email, user.email);
  assert.equal(result.contact.walletBalance, 1200);
});

test('platform contact record routes reject tenant staff', () => {
  const router = require('../routes/contact.routes');
  const platform = router.stack.find(layer => layer.name === 'router' && layer.match('/platform/contact'));
  const guard = platform.handle.stack[0].handle;
  for (const role of ['tenant_owner', 'tenant_admin', 'tenant_staff', 'customer']) {
    assert.throws(() => guard({ user: { role } }, {}, () => {}), { statusCode: 403 });
  }
  for (const role of ['super_admin', 'admin']) {
    let accepted = false;
    guard({ user: { role } }, {}, () => { accepted = true; });
    assert.equal(accepted, true);
  }
});

test('the Contacts root only dispatches an explicitly requested platform workspace for platform staff', () => {
  const router = require('../routes/contact.routes');
  const directory = router.stack.find(layer => layer.name === 'platformDirectory').handle;
  const base = { path: '/', method: 'GET', user: { role: 'tenant_admin' } };
  const res = { set() {} };
  assert.throws(() => directory({ ...base, query: { scope: 'platform' } }, res, () => {}), { statusCode: 403 });
  let fallsThrough = false;
  directory({ ...base, query: {} }, res, () => { fallsThrough = true; });
  assert.equal(fallsThrough, true);
});

test('marketplace staff can edit contact names and phone without changing account ownership or history', async t => {
  t.mock.method(User, 'findOne', () => query(user));
  const orders = [{ user: id, status: 'delivered', paymentStatus: 'paid', totalAmount: 9500 }];
  t.mock.method(Order, 'find', filter => {
    assert.equal(filter.user, id);
    return query(orders);
  });
  const update = t.mock.method(User, 'updateOne', async (filter, change) => {
    assert.equal(filter._id, id);
    assert.equal(filter.tenant, null);
    assert.deepEqual(change.$set, {
      firstName: 'Adaeze', lastName: 'Obi', displayName: 'Adaeze Obi',
      phone: '+234 801 234 5678', updatedBy: id,
    });
    return { matchedCount: 1 };
  });

  await assert.rejects(run(controller.update, { params: { id }, body: { phone: '123' } }), { statusCode: 400 });
  await assert.rejects(run(controller.update, { params: { id }, body: { firstName: ' ' } }), { statusCode: 400 });
  const { contact } = await run(controller.update, {
    params: { id },
    body: { firstName: ' Adaeze ', lastName: 'Obi', phone: '+234 801 234 5678', marketplacePaymentLink: 'replacement' },
  });
  assert.equal(update.mock.callCount(), 1);
  assert.equal(contact.firstName, 'Adaeze');
  assert.equal(contact.lastName, 'Obi');
  assert.equal(contact.phone, '+234 801 234 5678');
  assert.equal(contact.key, `platform:${id}`);
  assert.equal(contact.totalSpent, 9500);
});

test('changing the marketplace email clears old credentials and revokes refresh tokens in the same transaction', async t => {
  const updatedAt = new Date('2026-11-01T00:00:00Z');
  t.mock.method(User, 'findOne', () => query({ ...user, updatedAt }));
  let duplicate = true;
  const lookup = t.mock.method(User, 'exists', async filter => {
    assert.equal(filter.email, 'new@example.com');
    assert.deepEqual(filter._id, { $ne: id });
    assert.deepEqual(filter.$or, [{ role: { $ne: 'customer' } }, { tenant: null }]);
    return duplicate;
  });
  const session = {};
  const transaction = t.mock.method(User.db, 'transaction', async callback => callback(session));
  const write = t.mock.method(User, 'updateOne', async (filter, change, options) => {
    assert.equal(filter.email, user.email);
    assert.equal(filter.updatedAt, updatedAt);
    assert.equal(change.$set.email, 'new@example.com');
    assert.equal(change.$set.isEmailVerified, false);
    assert.ok(change.$set.passwordChangedAt > new Date(Date.now() - 1000));
    assert.deepEqual(Object.keys(change.$unset).sort(), [
      'emailVerificationExpires', 'emailVerificationToken', 'passwordResetExpires', 'passwordResetToken',
    ]);
    assert.equal(options.session, session);
    return { matchedCount: 1 };
  });
  const RefreshToken = require('../models/RefreshToken');
  const revoke = t.mock.method(RefreshToken, 'revokeAllForUser', async (account, actor, reason, options) => {
    assert.equal(account, id);
    assert.equal(actor, id);
    assert.equal(reason, 'admin_revoke');
    assert.equal(options.session, session);
  });
  t.mock.method(Order, 'find', () => query([]));

  const edit = () => run(controller.update, { params: { id }, body: { email: ' NEW@example.com ' } });
  await assert.rejects(edit(), { statusCode: 409 });
  assert.equal(transaction.mock.callCount(), 0);
  duplicate = false;
  const { contact } = await edit();
  assert.equal(contact.email, 'new@example.com');
  assert.equal(lookup.mock.callCount(), 2);
  assert.equal(write.mock.callCount(), 1);
  assert.equal(revoke.mock.callCount(), 1);
});
