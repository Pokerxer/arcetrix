'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

// Walk-in intake: staff create a procurement request for a business that is
// not registered on the platform. The walk-in account is lightweight (no
// members, no billing) and excluded from the accounts review queue, but the
// quotation gate accepts it like an approved account.

const id = '507f1f77bcf86cd799439011';

test('walk-in intake creates the account and the request in one shot', async (t) => {
  const mongoose = require('mongoose');
  const BusinessAccount = require('../models/BusinessAccount');
  const BusinessRequest = require('../models/BusinessRequest');
  const routes = require('../routes/businessRequest.routes');
  const created = { accounts: [], requests: [] };
  t.mock.method(BusinessAccount, 'create', async ([document]) => {
    created.accounts.push(document);
    return [{ _id: id, ...document }];
  });
  t.mock.method(BusinessRequest, 'create', async (document) => {
    created.requests.push(document);
    return { ...document, _id: id, toObject: () => document };
  });
  const logAudit = t.mock.method(require('../utils/auditLog'), 'logAudit', async () => {});

  const res = { status(code) { this.code = code; return this; }, json(payload) { this.payload = payload; } };
  await routes.__test.createWalkIn({
    user: { _id: id, role: 'admin' },
    body: {
      business: { registeredName: 'Jabi Bar Lounge', contactName: 'Emeka Obi', email: 'emeka@jabibar.ng', phone: '08012345678', address: '2 Jabi Road', city: 'Abuja', state: 'FCT' },
      request: { title: 'Weekend restock', deliveryAddress: '2 Jabi Road, Abuja', items: [
        { name: 'Jameson 70cl', quantity: 12, unit: 'bottle' },
        { name: 'Chardonnay', quantity: 5, unit: 'pack', allowAlternatives: true },
      ] },
    },
  }, res);

  assert.equal(res.code, 201);
  const account = created.accounts[0];
  assert.equal(account.status, 'walk_in');
  assert.equal(account.registeredName, 'Jabi Bar Lounge');
  assert.deepEqual(account.members, []);
  const request = created.requests[0];
  assert.equal(String(request.organization), id);
  assert.equal(request.status, 'under_review');
  assert.equal(request.items.length, 2);
  assert.equal(request.items[1].allowAlternatives, true);
  assert.match(res.payload.data.business.registeredName, /Jabi Bar Lounge/);
  assert.equal(logAudit.mock.callCount(), 1);
});

test('only the business name is required — contact details are optional', async (t) => {
  const mongoose = require('mongoose');
  const BusinessAccount = require('../models/BusinessAccount');
  const BusinessRequest = require('../models/BusinessRequest');
  const routes = require('../routes/businessRequest.routes');
  const created = { accounts: [], requests: [] };
  t.mock.method(BusinessAccount, 'create', async ([document]) => {
    created.accounts.push(document);
    return [{ _id: id, ...document }];
  });
  t.mock.method(BusinessRequest, 'create', async (document) => {
    created.requests.push(document);
    return { ...document, _id: id, toObject: () => document };
  });
  t.mock.method(require('../utils/auditLog'), 'logAudit', async () => {});

  const res = { status(code) { this.code = code; return this; }, json(payload) { this.payload = payload; } };
  await routes.__test.createWalkIn({
    user: { _id: id, role: 'admin' },
    body: {
      business: { registeredName: 'Name-Only Bar' },
      request: { title: 'Restock', deliveryAddress: 'Somewhere in Abuja', items: [{ name: 'Jameson 70cl', quantity: 6, unit: 'bottle' }] },
    },
  }, res);
  assert.equal(res.code, 201);
  const account = created.accounts[0];
  assert.equal(account.status, 'walk_in');
  assert.equal(account.registeredName, 'Name-Only Bar');
  assert.equal(account.contactName, undefined);
  assert.equal(account.email, undefined);
});

test('walk-in intake validates the business name, provided contacts and the request lines', async (t) => {
  const routes = require('../routes/businessRequest.routes');
  const BusinessAccount = require('../models/BusinessAccount');
  t.mock.method(BusinessAccount, 'create', async () => { throw new Error('should not create'); });
  const res = { status(code) { this.code = code; return this; }, json(payload) { this.payload = payload; } };
  await assert.rejects(routes.__test.createWalkIn({
    user: { _id: id, role: 'admin' },
    body: { business: {}, request: { title: 't', deliveryAddress: 'a', items: [{ name: 'x', quantity: 1 }] } },
  }, res), /business name/i);
  await assert.rejects(routes.__test.createWalkIn({
    user: { _id: id, role: 'admin' },
    body: {
      business: { registeredName: 'X', email: 'not-an-email' },
      request: { title: 't', deliveryAddress: 'a', items: [{ name: 'x', quantity: 1 }] },
    },
  }, res), /valid business email/i);
  // Empty product lines are optional for walk-ins: the request is created
  // bare and the lines arrive via the scan-and-match upload instead.
  const created = { accounts: [], requests: [] };
  const BusinessRequest = require('../models/BusinessRequest');
  t.mock.method(BusinessAccount, 'create', async ([document]) => { created.accounts.push(document); return [{ _id: id, ...document }]; });
  t.mock.method(BusinessRequest, 'create', async (document) => { created.requests.push(document); return { ...document, _id: id, toObject: () => document }; });
  t.mock.method(require('../utils/auditLog'), 'logAudit', async () => {});
  await routes.__test.createWalkIn({
    user: { _id: id, role: 'admin' },
    body: {
      business: { registeredName: 'X' },
      request: { title: 't', deliveryAddress: 'a', items: [] },
    },
  }, res);
  assert.equal(created.accounts.length, 1);
});

test('the accounts review queue hides walk-in accounts by default', async (t) => {
  const directory = require('../services/businessAccountDirectory');
  const Account = require('../models/BusinessAccount');
  let filter;
  t.mock.method(Account, 'find', (f) => { filter = f; return { select: () => ({ sort: () => ({ skip: () => ({ limit: () => ({ lean: async () => [] }) }) }) }) }; });
  t.mock.method(Account, 'countDocuments', async () => 0);
  await directory.listForReview({});
  assert.deepEqual(filter.status, { $ne: 'walk_in' });
  await directory.listForReview({ status: 'walk_in' });
  assert.equal(filter.status, 'walk_in');
});

test('staff scan & match: attach a pasted list and append the reviewed rows', async (t) => {
  const mongoose = require('mongoose');
  const BusinessRequest = require('../models/BusinessRequest');
  const Product = require('../models/Product');
  const routes = require('../routes/businessRequest.routes');
  const walkin = {
    _id: id, organization: id, status: 'under_review', revision: 3, title: 'Sample walk-in order',
    deliveryAddress: 'Abuja', items: [], attachments: [], createdBy: id,
  };
  // findRequest + update + findOneAndUpdate all go through the model.
  const chain = result => {
    const c = { select: () => c, populate: () => c, sort: () => c, skip: () => c, limit: () => c, maxTimeMS: () => c,
      lean: async () => result, session: () => c, then: (resolve, reject) => Promise.resolve(result).then(resolve, reject) };
    return c;
  };
  let revision = 3;
  t.mock.method(BusinessRequest, 'findOne', () => chain(walkin));
  t.mock.method(BusinessRequest, 'updateOne', async (filter, change) => {
    assert.equal(filter.revision, revision);
    revision += 1;
    if (change.$push?.attachments) walkin.attachments.push(change.$push.attachments);
    if (change.$set?.items) walkin.items = change.$set.items;
    return { modifiedCount: 1 };
  });
  t.mock.method(BusinessRequest, 'findOneAndUpdate', (filter, change) => {
    assert.equal(filter.revision, revision - 1);
    walkin.items = change.$set.items;
    const saved = { ...walkin, toObject: () => walkin };
    return { select: () => ({ lean: async () => saved }) };
  });
  t.mock.method(require('../models/BusinessAccount'), 'findById', () => chain({ status: 'walk_in' }));
  // Catalogue matching: one exact candidate for the scanned row.
  t.mock.method(Product, 'find', () => chain([{
    _id: '507f1f77bcf86cd799439012', name: 'Jameson Black Barrel 70cl', brand: { name: 'Jameson' }, images: [],
  }]));

  // 1. Attach the pasted supplier list → suggestions + catalogue matches.
  const pasted = require('../services/businessRequestAttachments').pastedAttachment('6 x Jameson Black Barrel 70cl\n2 x Chardonnay\n');
  const res = { status(code) { this.code = code; return this; }, json(payload) { this.payload = payload; } };
  await routes.__test.attachStaffList({ params: { requestId: id }, user: { _id: id } }, res, pasted);
  assert.equal(res.code, 201);
  const rows = res.payload.data.items;
  assert.ok(Array.isArray(rows) && rows.length, 'the scan returns rows');
  assert.ok('quantity' in rows[0]);

  // 2. Append the reviewed rows as request lines.
  const appendRes = { status(code) { this.code = code; return this; }, json(payload) { this.payload = payload; } };
  await routes.__test.appendItems({ params: { requestId: id }, user: { _id: id, role: 'admin' },
    body: { items: [{ name: rows[0].name, quantity: rows[0].quantity, unit: rows[0].unit || 'bottles' }] },
  }, appendRes, (e) => { throw e; });
  assert.equal(appendRes.code, 200);
  assert.equal(walkin.items.length, 1);
  assert.equal(walkin.items[0].name, rows[0].name);
  assert.equal(revision, 4); // the attach bumped it; the append's $inc is database-side
});

for (const [accountStatus, alternatives] of [['walk_in', true], ['active', false]]) {
  test(`staff add product lines by hand (${accountStatus} account)`, async (t) => {
    const BusinessRequest = require('../models/BusinessRequest');
    const routes = require('../routes/businessRequest.routes');
    const request = {
      _id: id, organization: id, status: 'awaiting_supplier_quotations', revision: 7, title: 'Bar restock',
      deliveryAddress: 'Abuja', items: [{ _id: '507f1f77bcf86cd799439013', name: 'Jameson 70cl', quantity: 6, unit: 'bottle' }],
      attachments: [], createdBy: id,
    };
    const chain = result => {
      const c = { select: () => c, populate: () => c, lean: async () => result, session: () => c,
        then: (resolve, reject) => Promise.resolve(result).then(resolve, reject) };
      return c;
    };
    t.mock.method(BusinessRequest, 'findOne', () => chain(request));
    t.mock.method(require('../models/BusinessAccount'), 'findById', () => chain({ status: accountStatus }));
    const writes = [];
    t.mock.method(BusinessRequest, 'findOneAndUpdate', (filter, change) => {
      writes.push({ filter, change });
      const saved = { ...request, items: change.$set.items };
      return { select: () => ({ lean: async () => saved }) };
    });
    const res = { status(code) { this.code = code; return this; }, json(payload) { this.payload = payload; } };
    await routes.__test.appendItems({ params: { requestId: id }, user: { _id: id, role: 'admin' }, body: { source: 'manual', items: [
      { name: 'Monin Caramel Syrup', quantity: 2, unit: 'bottle', size: '70cl', allowAlternatives: false },
    ] } }, res, (e) => { throw e; });

    assert.equal(writes.length, 1);
    assert.equal(writes[0].filter.revision, 7, 'appends are guarded by the revision the staff member saw');
    const items = writes[0].change.$set.items;
    assert.deepEqual(items.map(item => item.name), ['Jameson 70cl', 'Monin Caramel Syrup']);
    assert.equal(items[1].allowAlternatives, alternatives);
    assert.match(JSON.stringify(writes[0].change), /Product lines added by staff\./);
  });
}

test('the accounts review queue hides walk-in accounts by default', async (t) => {
  const directory = require('../services/businessAccountDirectory');
  const Account = require('../models/BusinessAccount');
  let filter;
  t.mock.method(Account, 'find', (f) => { filter = f; return { select: () => ({ sort: () => ({ skip: () => ({ limit: () => ({ lean: async () => [] }) }) }) }) }; });
  t.mock.method(Account, 'countDocuments', async () => 0);
  await directory.listForReview({});
  assert.deepEqual(filter.status, { $ne: 'walk_in' });
  await directory.listForReview({ status: 'walk_in' });
  assert.equal(filter.status, 'walk_in');
});
