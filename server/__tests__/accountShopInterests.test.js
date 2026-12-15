const test = require('node:test');
const assert = require('node:assert/strict');
const User = require('../models/User');
const { accountShopInterests, pruneExpiredShopInterests } = require('../services/accountShopInterests');
const { updateUser, deleteUser } = require('../services/user.service');

const user = { _id: new (require('mongoose').Types.ObjectId)(), role: 'customer' };
const now = 50 * 86400000;
const event = { source: 'view', keys: ['category:whisky'], timestamp: now - 3000 };

test('ordinary profile updates cannot set or expose account Shop interests', async t => {
  const original = { generation: 'current', events: [event] };
  const doc = { ...user, shopInterestSync: original, save: async () => {}, populate: async () => {}, toObject() { return { ...this }; } };
  t.mock.method(User, 'findById', async () => doc);
  // shopInterestSync itself is stripped; the dotted path is outside the
  // admin-editable allowlist, so the whole update is refused (400).
  await assert.rejects(updateUser(String(user._id), {
    shopInterestSync: { generation: 'other', events: [] }, 'shopInterestSync.generation': 'other',
  }, user._id, user.role), { statusCode: 400 });
  assert.equal(doc.shopInterestSync, original);
  assert.equal(doc['shopInterestSync.generation'], undefined);
  const result = await updateUser(String(user._id), { shopInterestSync: { generation: 'other', events: [] } }, user._id, user.role);
  assert.equal(doc.shopInterestSync, original);
  assert.equal(result.shopInterestSync, undefined);
});

test('a fresh signed-in device can read the bounded profile from the same account', async t => {
  const generation = '11111111-1111-1111-1111-111111111111';
  const find = t.mock.method(User.collection, 'findOne', async () => ({ shopInterestSync: { generation, events: [event, { ...event, timestamp: 0 }] } }));
  const prune = t.mock.method(User.collection, 'updateOne', async () => ({}));
  const profile = await accountShopInterests(user, null, now);
  assert.deepEqual(profile, { accountId: String(user._id), generation, consentedAt: null, consentNoticeVersion: null, events: [event] });
  assert.deepEqual(find.mock.calls[0].arguments[0], { _id: user._id, role: 'customer', tenant: null, status: 'active' });
  assert.deepEqual(find.mock.calls[0].arguments[1].projection, { shopInterestSync: 1 });
  assert.deepEqual(prune.mock.calls[0].arguments, [
    { ...find.mock.calls[0].arguments[0], 'shopInterestSync.generation': generation },
    { $pull: { 'shopInterestSync.events': { timestamp: { $lte: 20 * 86400000 } } } },
  ]);
});

test('enable imports valid device interests only and disable clears the account profile', async t => {
  const update = t.mock.method(User.collection, 'findOneAndUpdate', async (_, operation) => operation.$set || {});
  const accountId = String(user._id);
  const profile = await accountShopInterests(user, { accountId, action: 'enable', events: [event, { ...event, keys: ['raw search'] }] }, now);
  assert.ok(profile.generation);
  assert.equal(profile.consentedAt, now);
  assert.equal(profile.consentNoticeVersion, 1);
  assert.deepEqual(profile.events, [event]);
  assert.deepEqual(await accountShopInterests(user, { accountId, action: 'disable' }, now), { accountId, generation: null, consentedAt: null, consentNoticeVersion: null, events: [] });
  assert.deepEqual(update.mock.calls[1].arguments[1], { $unset: { shopInterestSync: '' } });
});

test('retention sweep is report-only by default and removes only expired events when applied', async t => {
  const count = t.mock.method(User.collection, 'countDocuments', async () => 2);
  const update = t.mock.method(User.collection, 'updateMany', async () => ({ matchedCount: 2, modifiedCount: 2 }));
  assert.deepEqual(await pruneExpiredShopInterests({ now }), { accountsWithExpiredEvents: 2 });
  assert.equal(update.mock.callCount(), 0);
  assert.deepEqual(await pruneExpiredShopInterests({ now, apply: true }), { accountsWithExpiredEvents: 2, accountsPruned: 2 });
  assert.deepEqual(update.mock.calls[0].arguments, [count.mock.calls[0].arguments[0],
    { $pull: { 'shopInterestSync.events': { timestamp: { $lte: 20 * 86400000 } } } },
  ]);
});

test('soft deleting a user removes the synced profile in the same save', async t => {
  const doc = User.hydrate({ ...user, status: 'active' }, { shopInterestSync: 0 });
  const save = t.mock.method(doc, 'save', async () => doc);
  t.mock.method(User, 'findById', async () => doc);
  await deleteUser(String(user._id), 'super_admin');
  assert.equal(save.mock.callCount(), 1);
  assert.equal(doc.getChanges().$set.status, 'deleted');
  assert.equal(doc.getChanges().$unset.shopInterestSync, 1);
});

test('cross-account mutations are rejected and stale devices cannot append after withdrawal', async t => {
  const generation = '11111111-1111-1111-1111-111111111111';
  const update = t.mock.method(User.collection, 'findOneAndUpdate', async () => null);
  t.mock.method(User.collection, 'findOne', async () => ({}));
  const change = { accountId: String(user._id), action: 'record', event, generation };
  await assert.rejects(accountShopInterests(user, { ...change, accountId: 'another' }, now), { statusCode: 403 });
  await assert.rejects(accountShopInterests({ ...user, tenant: 'tenant-one' }, null, now), { statusCode: 403 });
  assert.equal(update.mock.callCount(), 0);
  const result = await accountShopInterests(user, change, now);
  assert.equal(result.generation, null);
  const [scope, pipeline] = update.mock.calls[0].arguments;
  assert.equal(scope['shopInterestSync.generation'], generation);
  assert.deepEqual(pipeline[0].$set['shopInterestSync.events'].$slice[0].$concatArrays[0], { $literal: [{ ...event, timestamp: now }] });
});
