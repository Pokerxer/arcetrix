'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { mockAuthUser, ROLE_USERS } = require('./helpers/routeAuthHarness');
const router = require('../routes/upload.routes');
const cloudinary = require('../services/cloudinary.service');

function dispatch(method, url, authorization, body = {}) {
  return new Promise((resolve, reject) => {
    const req = { method, url, headers: { authorization }, body };
    const res = {
      statusCode: 200,
      status(code) { this.statusCode = code; return this; },
      json() { resolve(this.statusCode); return this; },
    };
    router.handle(req, res, error => {
      if (error?.statusCode) resolve(error.statusCode);
      else reject(error || new Error('Upload route did not respond'));
    });
  });
}


test('permanent asset removal requires a platform administrator', async (t) => {
  const deleteOne = t.mock.method(cloudinary, 'deleteImage', async () => {});
  const deleteMany = t.mock.method(cloudinary, 'deleteMultipleImages', async () => []);

  for (const role of ['customer', 'tenant_owner', 'tenant_admin', 'tenant_staff', 'admin', 'super_admin']) {
    await t.test(role, async (roleTest) => {
      const authorization = mockAuthUser(roleTest, ROLE_USERS[role]);
      const expected = ['admin', 'super_admin'].includes(role) ? 200 : 403;
      const before = [deleteOne.mock.callCount(), deleteMany.mock.callCount()];
      assert.equal(await dispatch('DELETE', '/image/test-asset', authorization), expected);
      assert.equal(await dispatch('POST', '/images/delete', authorization, {
        publicIds: ['test-asset'],
      }), expected);
      const count = expected === 200 ? 1 : 0;
      assert.equal(deleteOne.mock.callCount(), before[0] + count);
      assert.equal(deleteMany.mock.callCount(), before[1] + count);
    });
  }
});
