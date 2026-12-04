'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const codes = require('../services/verification.service');
const limits = require('../middleware/emailVerificationLimits');
const requestLogger = require('../middleware/requestLogger');

test('verification codes are numeric, single-use and isolated by workflow', () => {
  const email = 'code-fixture@example.test';
  const code = codes.generateVerificationCode();
  assert.match(code, /^\d{6}$/);
  codes.storeVerificationCode(email, code);
  assert.equal(codes.hasPendingVerification(email, 'registration'), false);
  codes.storeVerificationCode(email, '123456', { firstName: 'Fixture' }, 'registration');
  assert.equal(codes.verifyCode(email, code).valid, true);
  assert.equal(codes.verifyCode(email, code).valid, false);
  assert.deepEqual(codes.verifyCode(email, '123456', 'registration'), {
    valid: true, userData: { firstName: 'Fixture' },
  });
});

test('older expiry timers leave replacement codes intact', t => {
  const expirations = [];
  t.mock.method(global, 'setTimeout', callback => {
    expirations.push(callback);
    return { unref() {} };
  });
  const email = 'expiry-fixture@example.test';
  codes.storeVerificationCode(email, '123456', {}, 'registration');
  const replacement = codes.resendVerificationCode(email, 'registration');
  assert.equal(replacement.success, true);
  expirations[0]();
  assert.equal(codes.verifyCode(email, replacement.code, 'registration').valid, true);
});

test('account and registration routes share their verification and delivery limits', () => {
  const users = require('../routes/user.routes');
  const registration = require('../routes/verification.routes');
  for (const [router, path, limiter] of [
    [users, '/verify-email', limits.verifyEmailLimit],
    [users, '/resend-verification', limits.sendEmailCodeLimit],
    [registration, '/verify-code', limits.verifyEmailLimit],
    [registration, '/send-code', limits.sendEmailCodeLimit],
    [registration, '/resend-code', limits.sendEmailCodeLimit],
  ]) {
    const layer = router.stack.find(({ route }) => route?.methods.post && route.path === path);
    assert.equal(layer.route.stack[0].handle, limiter, path);
  }
});

test('request diagnostics use the route template instead of request data', t => {
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = 'development';
  t.after(() => {
    if (previous === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous;
  });
  const log = t.mock.method(console, 'log', () => {});
  const req = { method: 'POST', originalUrl: '/api/users/reset-password/fixture?next=fixture' };
  const res = Object.assign(new EventEmitter(), { statusCode: 200 });
  requestLogger(req, res, () => { req.route = { path: '/reset-password/:token' }; });
  res.emit('finish');
  assert.deepEqual(log.mock.calls[0].arguments, ['POST /reset-password/:token 200']);
  assert.equal(requestLogger.routeLabel({ originalUrl: req.originalUrl }), '(unmatched route)');
});

test('registration email delivery never puts a verification code in the response', async t => {
  const controller = require('../controllers/verification.controller');
  const users = require('../services/user.service');
  const mail = require('../services/email.service');
  t.mock.method(users, 'findUserByEmail', async () => null);
  const sent = t.mock.method(mail, 'sendVerificationCodeEmail', async () => ({ success: true }));
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = 'development';
  t.after(() => {
    if (previous === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous;
  });
  const res = { status() { return this; }, json: t.mock.fn() };
  const body = {
    email: 'mail-fixture@example.test',
    firstName: 'Fixture',
    password: 'fixture-password',
  };
  const fail = error => { throw error; };
  await controller.sendVerificationCode({ body }, res, fail);
  await controller.resendVerificationCode({ body }, res, fail);
  assert.equal(sent.mock.callCount(), 2);
  assert.equal(res.json.mock.callCount(), 2);
  for (const { arguments: [payload] } of res.json.mock.calls) {
    assert.equal(Object.hasOwn(payload.data, 'code'), false);
  }
});
