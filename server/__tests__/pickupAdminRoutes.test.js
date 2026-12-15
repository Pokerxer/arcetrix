'use strict';
// Route-level guards for /api/admin/pickup — no DB. Feature flag 404,
// platform-admin-only 403 (with a real token, not a 401), REASON_REQUIRED,
// no mark-paid route. Every case sets PICKUP_FEATURE_ENABLED explicitly.
const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { mockAuthUser, ROLE_USERS } = require('./helpers/routeAuthHarness');
const AuditLog = require('../models/AuditLog');
const router = require('../routes/pickupAdmin.routes');

const TENANT = 'a'.repeat(24);
const SHOP = 'b'.repeat(24);
const KEY = `${'c'.repeat(24)}:${'d'.repeat(24)}:1`;

async function start() {
  const app = express();
  app.use(express.json());
  app.use('/api/admin/pickup', router);
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  const base = `http://127.0.0.1:${server.address().port}/api/admin/pickup`;
  return {
    call: async (method, path, { auth, body } = {}) => {
      const res = await fetch(base + path, {
        method,
        headers: { 'content-type': 'application/json', ...(auth ? { authorization: auth } : {}) },
        body: body && method !== 'GET' ? JSON.stringify(body) : undefined,
      });
      return { status: res.status, body: await res.json() };
    },
    close: () => new Promise((r) => server.close(r)),
  };
}

function withFlag(t, value) {
  const prev = process.env.PICKUP_FEATURE_ENABLED;
  if (value === undefined) delete process.env.PICKUP_FEATURE_ENABLED; else process.env.PICKUP_FEATURE_ENABLED = value;
  t.after(() => { if (prev === undefined) delete process.env.PICKUP_FEATURE_ENABLED; else process.env.PICKUP_FEATURE_ENABLED = prev; });
}

const WRITES = [
  ['PUT', '/config'],
  ['PUT', `/tenants/${TENANT}/vendor`],
  ['PUT', `/tenants/${TENANT}/branches/${SHOP}`],
  ['POST', `/tenants/${TENANT}/branches/${SHOP}/verify-address`],
  ['POST', `/tenants/${TENANT}/branches/${SHOP}/enable`],
  ['POST', `/tenants/${TENANT}/branches/${SHOP}/disable`],
  ['PUT', `/tenants/${TENANT}/branches/${SHOP}/variants/${KEY}/approval`],
  ['PUT', `/tenants/${TENANT}/branches/${SHOP}/variants/${KEY}/pricing`],
  ['PUT', `/tenants/${TENANT}/branches/${SHOP}/variants/${KEY}/shelf`],
];
const READS = [
  ['GET', '/config'],
  ['GET', `/tenants/${TENANT}`],
  ['GET', `/tenants/${TENANT}/audit`],
  ['GET', `/tenants/${TENANT}/branches/${SHOP}/variants`],
  ['GET', '/reconciliation'],
  ['POST', `/tenants/${TENANT}/branches/${SHOP}/variants/${KEY}/pricing/preview`],
];

for (const flag of [undefined, 'false', '1', 'TRUE']) {
  test(`flag ${flag === undefined ? 'missing' : `"${flag}"`} → every route 404s, even for super_admin`, async (t) => {
    withFlag(t, flag);
    const auth = mockAuthUser(t, ROLE_USERS.super_admin);
    const app = await start();
    try {
      for (const [m, path] of [...READS, ...WRITES]) {
        const anon = await app.call(m, path, { body: { reason: 'x' } });
        assert.equal(anon.status, 404, `${m} ${path} anonymous`);
        const r = await app.call(m, path, { auth, body: { reason: 'x' } });
        assert.equal(r.status, 404, `${m} ${path}`);
        assert.deepEqual(r.body, { success: false, code: 'NOT_FOUND', message: 'Not found' });
      }
    } finally { await app.close(); }
  });
}

test('flag on: unauthenticated → 401', async (t) => {
  withFlag(t, 'true');
  const app = await start();
  try {
    const r = await app.call('GET', '/config');
    assert.equal(r.status, 401);
    assert.equal(r.body.success, false);
    assert.equal(r.body.code, 'UNAUTHORIZED');
  } finally { await app.close(); }
});

for (const role of ['tenant_owner', 'tenant_admin', 'tenant_staff', 'customer']) {
  test(`flag on: ${role} → 403 on every route; denied writes are audited`, async (t) => {
    withFlag(t, 'true');
    const auth = mockAuthUser(t, ROLE_USERS[role]);
    const audits = [];
    t.mock.method(AuditLog, 'create', async (doc) => { audits.push(doc); return doc; });
    const app = await start();
    try {
      for (const [m, path] of [...READS, ...WRITES]) {
        const r = await app.call(m, path, { auth, body: { reason: 'try', enabled: true, status: 'approved' } });
        assert.equal(r.status, 403, `${role} ${m} ${path}`);
        assert.equal(r.body.code, 'FORBIDDEN');
      }
      const writeCount = WRITES.length + READS.filter(([m]) => m !== 'GET').length;
      assert.equal(audits.length, writeCount);
      assert.ok(audits.every((a) => a.action === 'PICKUP_ACCESS_DENIED' && a.result === 'denied' && a.actorRole === role));
      assert.equal(String(audits.find((a) => a.targetTenantId)?.targetTenantId), TENANT);
    } finally { await app.close(); }
  });
}

for (const role of ['super_admin', 'admin']) {
  test(`flag on: ${role} write without a reason → 400 REASON_REQUIRED (before any DB read)`, async (t) => {
    withFlag(t, 'true');
    const auth = mockAuthUser(t, ROLE_USERS[role]);
    const app = await start();
    try {
      for (const [m, path] of WRITES) {
        for (const body of [{}, { reason: '' }, { reason: '   ' }, { reason: 'x'.repeat(501) }, { reason: 42 }]) {
          const r = await app.call(m, path, { auth, body });
          assert.equal(r.status, 400, `${m} ${path} ${JSON.stringify(body).slice(0, 30)}`);
          assert.equal(r.body.code, 'REASON_REQUIRED');
          assert.equal(r.body.success, false);
        }
      }
    } finally { await app.close(); }
  });
}

test('no mark-paid route exists', async (t) => {
  withFlag(t, 'true');
  const auth = mockAuthUser(t, ROLE_USERS.super_admin);
  const app = await start();
  try {
    for (const path of ['/mark-paid', `/tenants/${TENANT}/mark-paid`, '/reservations/x/paid']) {
      const r = await app.call('POST', path, { auth, body: { reason: 'x', status: 'paid' } });
      assert.equal(r.status, 404, path);
    }
  } finally { await app.close(); }
});
