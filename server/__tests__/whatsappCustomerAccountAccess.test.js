'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const User = require('../models/User');
const RefreshToken = require('../models/RefreshToken');
const emails = require('../services/email.service');
const users = require('../services/user.service');

const email = 'ada.name+order@gmail.com';
const legacyEmail = 'adaname@gmail.com';
const customerId = '507f1f77bcf86cd799439011';
const paymentPage = '/my-account/pay/' + 'a'.repeat(48);
const selected = value => ({ select: async () => value });

test('login and password setup keep the saved email ahead of the legacy address', async () => {
  const router = require('../routes/user.routes');
  for (const path of ['/login', '/forgot-password']) {
    const route = router.stack.find(layer => layer.route?.path === path).route;
    const emailValidation = route.stack.find(layer => typeof layer.handle.run === 'function').handle;
    const req = { body: { email: ' Ada.Name+Order@gmail.com ' } };
    await emailValidation.run(req);
    assert.equal(req.savedEmail, email);
    assert.equal(req.body.email, legacyEmail);
  }
});

test('a saved WhatsApp account can set its first password using the emailed link and keep its identity', async t => {
  const customer = new User({ _id: customerId, email, firstName: 'Ada', role: 'customer', tenant: null });
  const originalSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'whatsapp-customer-account-test-only';
  t.after(() => {
    if (originalSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalSecret;
  });
  t.mock.method(customer, 'populate', async () => customer);
  t.mock.method(customer, 'save', async () => customer);
  t.mock.method(RefreshToken, 'store', async () => {});
  let savedToken;
  let resetUrl;
  let passwordWrites = 0;
  t.mock.method(User, 'findOne', filter => {
    if (filter.passwordResetToken) return selected(filter.passwordResetToken === savedToken ? customer : null);
    assert.equal(filter.email, email);
    assert.deepEqual(filter.$or, [{ role: { $ne: 'customer' } }, { tenant: null }]);
    return selected(customer);
  });
  t.mock.method(User, 'updateOne', async (filter, update) => {
    assert.equal(String(filter._id), customerId);
    assert.equal(filter.email, email);
    assert.equal(filter.status, 'active');
    if (!update.$set.passwordHash) {
      savedToken = update.$set.passwordResetToken;
      assert.ok(update.$set.passwordResetExpires > new Date());
      return { matchedCount: 1 };
    }
    assert.equal(filter.passwordResetToken, savedToken);
    assert.equal(update.$set.isEmailVerified, true);
    assert.equal(update.$set.email, undefined);
    assert.equal(update.$set.marketplacePaymentLink, undefined);
    assert.deepEqual(update.$unset, { passwordResetToken: '', passwordResetExpires: '' });
    customer.passwordHash = update.$set.passwordHash;
    passwordWrites += 1;
    savedToken = undefined;
    return { matchedCount: 1 };
  });
  const revoke = t.mock.method(RefreshToken, 'revokeAllForUser', async () => {});
  // reset retires every access token (tokenVersion) and records the change
  const bump = t.mock.method(User, 'findOneAndUpdate', () => ({ lean: async () => ({ tokenVersion: 1 }) }));
  t.mock.method(require('../models/AuditLog'), 'create', async () => ({}));
  const delivery = t.mock.method(emails, 'sendPasswordResetEmail', async payload => {
    assert.equal(payload.email, email);
    assert.equal(payload.setup, true);
    assert.equal(savedToken, crypto.createHash('sha256').update(payload.resetToken).digest('hex'));
    resetUrl = new URL(payload.resetUrl);
    assert.equal(resetUrl.origin, 'https://www.drinksharbour.com');
    assert.equal(resetUrl.pathname, '/reset-password');
    assert.equal(resetUrl.searchParams.get('redirect'), paymentPage);
  });

  await assert.rejects(users.loginUser(email, 'password', { legacyEmail }), /Invalid email or password/);
  await users.requestPasswordReset(email, { legacyEmail, redirect: paymentPage });
  assert.equal(delivery.mock.callCount(), 1);
  const token = resetUrl.searchParams.get('token');
  await users.resetPassword(token, 'Example1!');
  await assert.rejects(users.resetPassword(token, 'Example2!'), /Invalid or expired/);
  assert.equal(passwordWrites, 1);
  assert.equal(revoke.mock.callCount(), 1);
  const session = await users.loginUser(email, 'Example1!', { legacyEmail });
  assert.ok(session.token);
  assert.equal(String(session.user._id), customerId);
  assert.equal(session.user.email, email);
});

test('password requests retain the existing normalized-account fallback and reject external return paths', async t => {
  const lookups = [];
  const customer = new User({ _id: customerId, email: legacyEmail, firstName: 'Ada', role: 'customer', tenant: null });
  t.mock.method(User, 'findOne', filter => {
    lookups.push(filter.email);
    return selected(filter.email === legacyEmail ? customer : null);
  });
  t.mock.method(User, 'updateOne', async () => ({ matchedCount: 1 }));
  const delivery = t.mock.method(emails, 'sendPasswordResetEmail', async payload => {
    assert.equal(payload.email, legacyEmail);
    assert.equal(new URL(payload.resetUrl).searchParams.get('redirect'), '/my-account');
  });
  await users.requestPasswordReset(email, { legacyEmail, redirect: '//outside.example/pay' });
  assert.deepEqual(lookups, [email, legacyEmail]);
  assert.equal(delivery.mock.callCount(), 1);

  customer.status = 'suspended';
  await users.requestPasswordReset(email, { legacyEmail });
  assert.equal(delivery.mock.callCount(), 1);
});
