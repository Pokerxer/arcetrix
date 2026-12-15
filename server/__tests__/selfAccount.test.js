// Self-service account API behind Arcetrix Core's avatar menu:
//   GET /api/users/me, PUT /api/users/me, PATCH /api/users/preferences,
//   POST|DELETE /api/users/avatar, POST /api/users/change-password.
//
// The express-validator chains on these routes are inert (see
// server/middleware/validation.middleware.js `validate`), so every rule here is
// enforced in services/selfAccount.service.js and pinned by these tests.
// No database: Mongoose model statics are mocked; documents are real `User`
// instances where schema casting matters.

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const User = require('../models/User');
const RefreshToken = require('../models/RefreshToken');
const AuditLog = require('../models/AuditLog');
const selfAccount = require('../services/selfAccount.service');
const userService = require('../services/user.service');
const userController = require('../controllers/user.controller');

const oid = () => new mongoose.Types.ObjectId();

function chain(result) {
  const q = {
    populate: () => q,
    select: () => q,
    lean: async () => result,
  };
  return q;
}

function mockRes() {
  const res = { headers: {}, cookies: [] };
  res.status = (code) => { res._status = code; return res; };
  res.json = (body) => { res._body = body; return res; };
  res.set = (k, v) => { res.headers[k] = v; return res; };
  res.cookie = (name) => { res.cookies.push(name); return res; };
  res.clearCookie = (name) => { res.cookies.push(`clear:${name}`); return res; };
  return res;
}

async function run(handler, req) {
  const res = mockRes();
  let error;
  await handler(req, res, (err) => { error = err; });
  return { res, error };
}

// ── GET /me ──────────────────────────────────────────────────────────────────

test('GET /me returns profile fields and never secrets', async (t) => {
  const tenantId = oid();
  const leaked = {
    _id: oid(), email: 'ada@shop.test', firstName: 'Ada', lastName: 'Obi', phone: '+2348030000000',
    avatar: { url: 'https://res.cloudinary.com/x/ada.png', publicId: 'drinksharbour/avatars/ada' },
    role: 'tenant_admin', status: 'active', mfaEnabled: true, createdAt: new Date('2026-01-01'),
    tenant: { _id: tenantId, name: 'Wyn City', slug: 'wyncity' },
    passwordHash: 'hash', mfaSecret: 'SECRET', mfaBackupCodes: ['a'], posPinHash: 'pin',
    emailVerificationToken: 't', passwordResetToken: 'r', passwordResetExpires: new Date(),
    emailVerificationExpires: new Date(), platformContactNotes: 'n', marketplacePaymentLink: 'l',
    shopInterestSync: {}, customRoleAssignmentId: oid(), loginScope: 'platform', __v: 3,
    notificationPreferences: { stock: { inApp: false } },
  };
  t.mock.method(User, 'findById', () => chain(leaked));
  const profile = await selfAccount.getOwnProfile(leaked._id);

  for (const secret of ['passwordHash', 'mfaSecret', 'mfaBackupCodes', 'posPinHash',
    'emailVerificationToken', 'passwordResetToken', 'passwordResetExpires', 'emailVerificationExpires',
    'platformContactNotes', 'marketplacePaymentLink', 'shopInterestSync', 'customRoleAssignmentId',
    'loginScope', '__v']) {
    assert.equal(Object.hasOwn(profile, secret), false, `${secret} must not be returned`);
  }
  assert.equal(profile.name, 'Ada Obi');
  assert.equal(profile.phone, '+2348030000000');
  assert.equal(profile.avatarUrl, 'https://res.cloudinary.com/x/ada.png');
  assert.equal(profile.mfaEnabled, true);
  assert.equal(profile.role, 'tenant_admin');
  assert.deepEqual(
    { name: profile.tenant.name, slug: profile.tenant.slug, subdomain: profile.tenant.subdomain },
    { name: 'Wyn City', slug: 'wyncity', subdomain: 'wyncity.drinksharbour.com' }
  );
  assert.equal(profile.businessName, 'Wyn City');
  assert.equal(String(profile.tenant._id), String(tenantId), 'tenant._id kept for existing clients');
  assert.deepEqual(profile.notificationPreferences.stock, { inApp: false, email: false });
  assert.deepEqual(profile.notificationPreferences.expiry, { inApp: true, email: false }, 'absent = in-app on, email off');
  assert.equal(profile.mfaBackupCodesRemaining, 1, 'count only');
  assert.equal(Object.hasOwn(profile, 'tokenVersion'), false);
  assert.ok(profile.notificationCategories.find((c) => c.key === 'stock' && c.available));
});

test('GET /me is no-store', async (t) => {
  t.mock.method(selfAccount, 'getOwnProfile', async () => ({ _id: 'u1' }));
  const { res, error } = await run(userController.getMyProfile, { user: { _id: 'u1' } });
  assert.equal(error, undefined);
  assert.equal(res.headers['Cache-Control'], 'private, no-store');
  assert.equal(res._body.data._id, 'u1');
});

// ── PUT /me ──────────────────────────────────────────────────────────────────

test('PUT /me rejects authority and money fields instead of applying them', async (t) => {
  const update = t.mock.method(User, 'findOneAndUpdate', () => chain({}));
  for (const field of ['role', 'tenant', 'status', 'isEmailVerified', 'customRole', 'walletBalance',
    'loyaltyPoints', 'posAccess', 'posPermissions', 'mfaEnabled', 'customPermissions',
    'venueDeniedActions', 'email', 'passwordHash', 'employeeProfile', 'referralCode']) {
    await assert.rejects(
      selfAccount.updateOwnProfile(oid(), { firstName: 'Ada', [field]: 'x' }),
      (err) => err.statusCode === 400 && err.message.includes(field),
      field
    );
  }
  assert.equal(update.mock.callCount(), 0, 'nothing written');
});

test('PUT /me whitelists name/phone/avatar, scopes the write to the caller and recomputes displayName', async (t) => {
  const id = oid();
  const update = t.mock.method(User, 'findOneAndUpdate', () => chain({ _id: id, firstName: 'Ada', lastName: 'Obi' }));
  await selfAccount.updateOwnProfile(id, {
    firstName: '  Ada ', lastName: 'Obi', phoneNumber: '0803 000 0000',
    avatar: { url: 'https://res.cloudinary.com/dh/image/upload/abc.png', publicId: 'drinksharbour/avatars/abc' },
  });
  const [filter, op, options] = update.mock.calls[0].arguments;
  assert.deepEqual(filter, { _id: id, status: 'active' });
  assert.deepEqual(op.$set, {
    firstName: 'Ada', lastName: 'Obi', displayName: 'Ada Obi', phone: '08030000000',
    avatar: { url: 'https://res.cloudinary.com/dh/image/upload/abc.png', publicId: 'drinksharbour/avatars/abc' },
  });
  assert.equal(options.runValidators, true);
});

test('PUT /me validates values and clears optional ones', async (t) => {
  const update = t.mock.method(User, 'findOneAndUpdate', () => chain({ _id: 'x', firstName: 'A' }));
  const bad = [
    { firstName: '' }, { firstName: 7 }, { firstName: 'x'.repeat(51) }, { lastName: 'y'.repeat(51) },
    { phone: 'call me' }, { phone: '+1' }, { phone: 12345678 }, { avatar: 'javascript:alert(1)' },
    { avatar: { url: 'https://evil.test/a.png' } }, { avatar: 'https://res.cloudinary.com.evil.test/a.png' },
    { avatar: { url: 'https://res.cloudinary.com/a.png', extra: 1 } },
    { avatar: `https://res.cloudinary.com/${'a'.repeat(2100)}` },
    { avatar: { url: 'http://insecure.test/a.png' } }, { avatar: { url: 'https://res.cloudinary.com/dh/a.png', publicId: '../../x y' } },
    {},
  ];
  for (const body of bad) await assert.rejects(selfAccount.updateOwnProfile(oid(), body), { statusCode: 400 }, JSON.stringify(body));
  assert.equal(update.mock.callCount(), 0);

  t.mock.method(User, 'findById', () => chain({ firstName: 'Ada', lastName: 'Obi' }));
  await selfAccount.updateOwnProfile(oid(), { phone: '', lastName: '', avatar: null });
  const op = update.mock.calls[0].arguments[1];
  assert.deepEqual(op.$unset, { phone: '', lastName: '', avatar: '' });
  assert.equal(op.$set.displayName, 'Ada');
});

test('PUT /me returns 404 when the caller is no longer active', async (t) => {
  t.mock.method(User, 'findOneAndUpdate', () => chain(null));
  t.mock.method(User, 'findById', () => chain({ firstName: 'Old', lastName: 'Obi' }));
  await assert.rejects(selfAccount.updateOwnProfile(oid(), { firstName: 'Ada' }), { statusCode: 404 });
});

test('PUT /me controller never routes through the admin updateUser path', async (t) => {
  const admin = t.mock.method(userService, 'updateUser', async () => ({}));
  const own = t.mock.method(selfAccount, 'updateOwnProfile', async () => ({ _id: 'u1' }));
  const { error } = await run(userController.updateMyProfile, { user: { _id: 'u1', role: 'tenant_staff' }, body: { firstName: 'A' } });
  assert.equal(error, undefined);
  assert.equal(admin.mock.callCount(), 0);
  assert.equal(own.mock.calls[0].arguments[0], 'u1');
});

// ── PATCH /preferences ───────────────────────────────────────────────────────

test('PATCH /preferences stores per-category in-app switches and returns the normalized shape', async (t) => {
  const id = oid();
  const update = t.mock.method(User, 'findOneAndUpdate', (_f, op) => chain({
    _id: id, role: 'tenant_owner', tenant: oid(), language: 'en', preferredCurrency: 'NGN',
    notificationPreferences: { stock: { inApp: false } },
  }));
  const result = await selfAccount.updateOwnPreferences({ _id: id, role: 'tenant_owner', tenant: oid() }, {
    notifications: { stock: { inApp: false }, expiry: { inApp: true } },
    language: 'fr',
  });
  const [filter, op] = update.mock.calls[0].arguments;
  assert.deepEqual(filter, { _id: id, status: 'active' });
  assert.deepEqual(op.$set, {
    'notificationPreferences.stock.inApp': false,
    'notificationPreferences.expiry.inApp': true,
    language: 'fr',
  });
  assert.deepEqual(Object.keys(result.notificationPreferences).sort(),
    ['approvals', 'expiry', 'newTenants', 'performance', 'products', 'stock', 'suggestions', 'system']);
  // email is opt-in: absent = false, and only stock/expiry carry it
  assert.deepEqual(result.notificationPreferences.stock, { inApp: false, email: false });
  assert.deepEqual(result.notificationPreferences.performance, { inApp: true });
  assert.ok(Array.isArray(result.notificationCategories));
});

test('PATCH /preferences rejects unknown categories, unsupported channels and junk', async (t) => {
  const update = t.mock.method(User, 'findOneAndUpdate', () => chain({}));
  const user = { _id: oid(), role: 'tenant_owner', tenant: oid() };
  for (const body of [
    { notifications: { marketing: { inApp: false } } },
    { notifications: { performance: { email: true } } },
    { notifications: { approvals: { email: true } } },
    { notifications: { stock: { email: 'yes' } } },
    { notifications: { stock: { whatsapp: true } } },
    { notifications: { stock: { inApp: 'no' } } },
    { notifications: true },
    { theme: 'dark' },
    { language: 'de' },
    { preferredCurrency: 'JPY' },
    { notifications: { __proto__: { stock: { inApp: false } } } },
    {},
  ]) await assert.rejects(selfAccount.updateOwnPreferences(user, body), { statusCode: 400 }, JSON.stringify(body));
  assert.equal(update.mock.callCount(), 0);
});

test('User schema persists notificationPreferences (strict mode would drop an undeclared path)', () => {
  const doc = new User({ email: 'a@b.test', firstName: 'A', notificationPreferences: { stock: { inApp: false } } });
  assert.equal(doc.notificationPreferences.stock.inApp, false);
});

// ── Avatar ───────────────────────────────────────────────────────────────────

test('POST /avatar with a URL stores {url} on the nested avatar path', async (t) => {
  const update = t.mock.method(User, 'findOneAndUpdate', () => chain({ avatar: { url: 'https://res.cloudinary.com/dh/a.png' } }));
  const result = await selfAccount.setOwnAvatar(oid(), { avatarUrl: 'https://res.cloudinary.com/dh/a.png' });
  assert.deepEqual(update.mock.calls[0].arguments[1], { $set: { avatar: { url: 'https://res.cloudinary.com/dh/a.png' } } });
  assert.equal(result.avatarUrl, 'https://res.cloudinary.com/dh/a.png');
  await assert.rejects(selfAccount.setOwnAvatar(oid(), { avatarUrl: 'ftp://x/a.png' }), { statusCode: 400 });
  await assert.rejects(selfAccount.setOwnAvatar(oid(), {}), { statusCode: 400 });
});

test('POST /avatar with a file uploads to Cloudinary avatars and refuses SVG', async (t) => {
  const cloudinary = require('../services/cloudinary.service');
  const upload = t.mock.method(cloudinary, 'uploadImage', async () => ({ url: 'https://res.cloudinary.com/x/u.png', publicId: 'drinksharbour/avatars/u' }));
  const update = t.mock.method(User, 'findOneAndUpdate', () => chain({ avatar: { url: 'https://res.cloudinary.com/x/u.png' } }));
  const id = oid();
  await selfAccount.setOwnAvatar(id, {}, { buffer: Buffer.from('png'), mimetype: 'image/png' });
  assert.equal(upload.mock.calls[0].arguments[1].folder, 'avatars');
  assert.deepEqual(update.mock.calls[0].arguments[1].$set.avatar,
    { url: 'https://res.cloudinary.com/x/u.png', publicId: 'drinksharbour/avatars/u' });
  await assert.rejects(selfAccount.setOwnAvatar(id, {}, { buffer: Buffer.from('<svg/>'), mimetype: 'image/svg+xml' }), { statusCode: 400 });
  assert.equal(upload.mock.callCount(), 1);
});

test('DELETE /avatar unsets the avatar', async (t) => {
  const update = t.mock.method(User, 'findOneAndUpdate', () => chain({}));
  await selfAccount.removeOwnAvatar(oid());
  assert.deepEqual(update.mock.calls[0].arguments[1], { $unset: { avatar: '' } });
});

// ── Change password ──────────────────────────────────────────────────────────

function passwordUser(hash) {
  const doc = { _id: oid(), passwordHash: hash, save: async () => {} };
  return doc;
}

test('change-password rejects non-string, oversized and weak input before touching bcrypt', async (t) => {
  const find = t.mock.method(User, 'findById', () => ({ select: async () => passwordUser('x') }));
  for (const body of [
    { currentPassword: ['a'], newPassword: 'Str0ng!Pass' },
    { currentPassword: 'old', newPassword: { $gt: '' } },
    { currentPassword: 'old', newPassword: `Aa1!${'x'.repeat(130)}` },
    { currentPassword: 'old', newPassword: 'weakpass' },
  ]) {
    const { error } = await run(userController.changePassword, { user: { _id: 'u1' }, body });
    assert.equal(error?.statusCode, 400, JSON.stringify(body));
  }
  assert.equal(find.mock.callCount(), 0);
});

test('change-password: wrong current password is refused; no password set gives a clear 400', async (t) => {
  const hash = await bcrypt.hash('Old!Pass1', 4);
  const revoke = t.mock.method(RefreshToken, 'revokeAllForUser', async () => ({}));
  t.mock.method(User, 'findById', () => ({ select: async () => passwordUser(hash) }));
  await assert.rejects(userService.changePassword(oid(), 'Wrong!Pass1', 'New!Pass12'), { statusCode: 400 });
  t.mock.restoreAll();
  t.mock.method(RefreshToken, 'revokeAllForUser', async () => ({}));
  t.mock.method(User, 'findById', () => ({ select: async () => passwordUser(undefined) }));
  await assert.rejects(userService.changePassword(oid(), 'Old!Pass1', 'New!Pass12'),
    (err) => err.statusCode === 400 && /no password/i.test(err.message));
  assert.equal(revoke.mock.callCount(), 0);
});

test('change-password success stamps passwordChangedAt, revokes every refresh token and clears cookies', async (t) => {
  const hash = await bcrypt.hash('Old!Pass1', 4);
  const doc = passwordUser(hash);
  t.mock.method(User, 'findById', () => ({ select: async () => doc }));
  const revoke = t.mock.method(RefreshToken, 'revokeAllForUser', async () => ({}));
  const bump = t.mock.method(User, 'findOneAndUpdate', () => chain({ tokenVersion: 1 }));
  const audit = t.mock.method(AuditLog, 'create', async () => ({}));
  const { res, error } = await run(userController.changePassword, {
    user: { _id: doc._id }, body: { currentPassword: 'Old!Pass1', newPassword: 'New!Pass12' },
  });
  assert.equal(error, undefined);
  assert.ok(doc.passwordChangedAt instanceof Date);
  assert.ok(await bcrypt.compare('New!Pass12', doc.passwordHash));
  assert.equal(String(revoke.mock.calls[0].arguments[0]), String(doc._id));
  assert.equal(res._body.data.reauthenticate, true);
  assert.ok(res.cookies.some((c) => c.startsWith('clear:')), 'auth cookies cleared');
  // instant revocation: tokenVersion bumped, event recorded
  assert.deepEqual(bump.mock.calls[0].arguments[1], { $inc: { tokenVersion: 1 } });
  assert.equal(audit.mock.calls[0].arguments[0].action, 'ACCOUNT_PASSWORD_CHANGED');
});

// ── Security review (workstream D) regressions ───────────────────────────────

test('PUT /me with every forbidden field leaves the stored account untouched', async (t) => {
  const doc = new User({ email: 'ada@shop.test', firstName: 'Ada', role: 'tenant_staff', tenant: oid() });
  const before = JSON.stringify(doc.toObject());
  const writes = [];
  t.mock.method(User, 'findOneAndUpdate', (...args) => { writes.push(args); return chain(doc.toObject()); });
  t.mock.method(User, 'findById', () => chain(doc.toObject()));
  const forbidden = {
    role: 'super_admin', tenant: String(oid()), customRole: String(oid()), status: 'active',
    isEmailVerified: true, isAgeVerified: true, email: 'evil@x.test', passwordHash: 'x',
    walletBalance: 1e9, platformWalletBalance: 1e9, loyaltyPoints: 1e9, loyaltyTier: 'vault',
    loyaltyLifetimePoints: 1e9, mfaEnabled: false, mfaSecret: 'S', mfaBackupCodes: ['A'],
    posAccess: true, posPermissions: ['pos:refund'], posPinHash: 'p', venueDeniedActions: [],
    referralCode: 'DH-X', employeeProfile: { privateContact: { bankAccounts: [{ accountNumber: '1' }] } },
    'employeeProfile.work.manager': String(oid()), 'employeeProfile.attendance.rfidBadge': '123',
    failedLoginAttempts: 0, accountLockedUntil: null, loginScope: 'x', createdBy: String(oid()),
  };
  for (const [field, value] of Object.entries(forbidden)) {
    await assert.rejects(selfAccount.updateOwnProfile(doc._id, { firstName: 'Eve', [field]: value }), { statusCode: 400 }, field);
  }
  await assert.rejects(selfAccount.updateOwnProfile(doc._id, { firstName: 'Eve', ...forbidden }), { statusCode: 400 });
  assert.equal(writes.length, 0, 'no write reached the database');
  assert.equal(JSON.stringify(doc.toObject()), before, 'stored values unchanged');
});

test('admin PUT /users/:id cannot grant admin/super_admin, touch a super admin, or change own authority', async (t) => {
  const adminId = oid();
  const target = { _id: oid(), role: 'tenant_staff', save: async () => {}, populate: async () => {}, toObject() { return { ...this }; } };
  t.mock.method(User, 'findById', async (id) => (String(id) === String(adminId)
    ? { _id: adminId, role: 'admin', save: async () => {}, populate: async () => {}, toObject() { return { ...this }; } }
    : target));
  for (const role of ['admin', 'super_admin']) {
    await assert.rejects(userService.updateUser(String(target._id), { role }, adminId, 'admin'), { statusCode: 403 }, role);
  }
  await assert.rejects(userService.updateUser(String(adminId), { role: 'super_admin' }, adminId, 'admin'), { statusCode: 403 });
  await assert.rejects(userService.updateUser(String(adminId), { tenant: String(oid()) }, adminId, 'admin'), { statusCode: 403 });
  await assert.rejects(userService.updateUser(String(adminId), { customRole: String(oid()) }, adminId, 'admin'), { statusCode: 403 });
  target.role = 'super_admin';
  await assert.rejects(userService.updateUser(String(target._id), { firstName: 'X' }, adminId, 'admin'), { statusCode: 403 });
  // super_admin keeps the power to grant admin
  target.role = 'tenant_staff';
  await userService.updateUser(String(target._id), { role: 'admin' }, oid(), 'super_admin');
  assert.equal(target.role, 'admin');
});

test('avatar URL validation is linear-time (old regex backtracked exponentially)', () => {
  const started = Date.now();
  for (const evil of [`${'a'.repeat(40)}!`, `https://${'a.'.repeat(5000)}`, `${'-'.repeat(10000)}`]) {
    assert.throws(() => selfAccount.parseAvatarUrl(evil), { statusCode: 400 });
  }
  assert.ok(Date.now() - started < 200, 'validation must not backtrack');
  assert.throws(() => userService.updateUserAvatar && selfAccount.parseAvatarUrl('http://res.cloudinary.com/a.png'), { statusCode: 400 });
});

test('wrong current passwords count toward the 5-strike lockout and a locked account is refused', async (t) => {
  const hash = await bcrypt.hash('Old!Pass1', 4);
  const doc = passwordUser(hash);
  t.mock.method(User, 'findById', () => ({ select: async () => doc }));
  t.mock.method(RefreshToken, 'revokeAllForUser', async () => ({}));
  for (let i = 0; i < 5; i += 1) {
    await assert.rejects(userService.changePassword(doc._id, 'Wrong!Pass1', 'New!Pass12'), { statusCode: 400 });
  }
  assert.equal(doc.failedLoginAttempts, 5);
  assert.ok(doc.accountLockedUntil > new Date());
  await assert.rejects(userService.changePassword(doc._id, 'Old!Pass1', 'New!Pass12'), { statusCode: 403 },
    'even the right password is refused while locked');
});

test('MFA enable/disable require the current password and a string code', async (t) => {
  const mfaController = require('../controllers/mfa.controller');
  const mfaService = require('../services/mfa.service');
  const enable = t.mock.method(mfaService, 'enableMfa', async () => ({ secret: 's', otpauthUrl: 'o' }));
  const disable = t.mock.method(mfaService, 'disableMfa', async () => ({}));
  const hash = await bcrypt.hash('Old!Pass1', 4);
  t.mock.method(User, 'findById', () => ({ select: async () => passwordUser(hash) }));
  const bump = t.mock.method(User, 'findOneAndUpdate', () => chain({ tokenVersion: 1 }));
  t.mock.method(AuditLog, 'create', async () => ({}));

  let r = await run(mfaController.enableMfa, { user: { _id: 'u1' }, body: {} });
  assert.equal(r.error?.statusCode, 400);
  r = await run(mfaController.enableMfa, { user: { _id: 'u1' }, body: { currentPassword: 'Wrong!Pass1' } });
  assert.equal(r.error?.statusCode, 400);
  assert.equal(enable.mock.callCount(), 0);
  r = await run(mfaController.enableMfa, { user: { _id: 'u1' }, body: { currentPassword: 'Old!Pass1' } });
  assert.equal(r.error, undefined);
  assert.equal(enable.mock.callCount(), 1);

  r = await run(mfaController.disableMfa, { user: { _id: 'u1' }, body: { code: 123456, currentPassword: 'Old!Pass1' } });
  assert.equal(r.error?.statusCode, 400, 'numeric code refused');
  r = await run(mfaController.disableMfa, { user: { _id: 'u1' }, body: { code: '123456' } });
  assert.equal(r.error?.statusCode, 400, 'password required');
  assert.equal(disable.mock.callCount(), 0);
  r = await run(mfaController.disableMfa, { user: { _id: 'u1' }, body: { code: '123456', currentPassword: 'Old!Pass1' } });
  assert.equal(r.error, undefined);
  assert.equal(disable.mock.callCount(), 1);
  assert.equal(bump.mock.callCount(), 1, 'MFA off bumps tokenVersion');
  assert.throws(() => mfaService.assertCode(['A']), { statusCode: 400 });
  assert.throws(() => mfaService.assertCode({ $ne: '' }), { statusCode: 400 });
});

test('admin PUT /users/:id rejects money, MFA, POS and HR fields and writes nothing', async (t) => {
  const adminId = oid();
  let saved = 0;
  const target = {
    _id: oid(), role: 'customer', platformWalletBalance: 0, mfaEnabled: true,
    save: async () => { saved += 1; }, populate: async () => {}, toObject() { return { ...this }; },
  };
  t.mock.method(User, 'findById', async () => target);
  const forbidden = {
    platformWalletBalance: 5e6, walletBalance: 1e6, loyaltyPoints: 1e6, loyaltyTier: 'vault',
    mfaEnabled: false, mfaSecret: 'X', mfaBackupCodes: ['AAAA1111'],
    posAccess: true, posPermissions: ['pos:refund'], employeeProfile: {}, passwordChangedAt: new Date(0),
  };
  for (const [key, value] of Object.entries(forbidden)) {
    await assert.rejects(
      userService.updateUser(String(target._id), { [key]: value }, adminId, 'admin'),
      { statusCode: 400 }, key,
    );
  }
  assert.equal(saved, 0);
  assert.equal(target.platformWalletBalance, 0);
  assert.equal(target.mfaEnabled, true);
  // allowed profile/admin fields still apply
  await userService.updateUser(String(target._id), { firstName: 'Ada', status: 'active', customRole: undefined }, adminId, 'admin');
  assert.equal(target.firstName, 'Ada');
  assert.equal(saved, 1);
});

test('bulkUpdateUsers service drops fields outside the allowlist even if the controller is bypassed', async (t) => {
  const updates = [];
  const u = { _id: oid(), role: 'customer', tenant: null, save: async () => {} };
  t.mock.method(User, 'find', async () => [u]);
  t.mock.method(User, 'updateMany', async (filter, update) => { updates.push(update); return { modifiedCount: 1, matchedCount: 1 }; });
  t.mock.method(User, 'bulkWrite', async (ops) => { updates.push(ops); return { modifiedCount: 1 }; });
  await userService.bulkUpdateUsers([String(u._id)], { platformWalletBalance: 5e6, mfaEnabled: false, firstName: 'B' }, oid(), 'super_admin')
    .catch(() => {});
  const blob = JSON.stringify(updates) + JSON.stringify(u);
  assert.ok(!/platformWalletBalance|mfaEnabled/.test(blob), blob);
});
