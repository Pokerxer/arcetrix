'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { Types } = require('mongoose');
const Account = require('../models/BusinessAccount');
const { requireBusinessMember, requireBusinessAdmin } = require('../middleware/businessAccount.middleware');
const policy = require('../services/businessAccountPolicy');

function run(middleware, req) {
  return new Promise((resolve, reject) => middleware(req, {}, error => error ? reject(error) : resolve()));
}

test('member lookup is scoped to the organization and active membership', async t => {
  const user = new Types.ObjectId();
  const orgId = new Types.ObjectId();
  const req = { user: { _id: user }, params: { orgId: String(orgId) } };
  t.mock.method(Account, 'findOne', filter => {
    assert.deepEqual(filter, { _id: String(orgId), 'members.user': user });
    return { lean: async () => ({ status: 'approved', members: [{ user, role: 'read_only' }] }) };
  });
  await run(requireBusinessMember(), req);
  assert.equal(req.businessRole, 'read_only');
  await assert.rejects(run(requireBusinessMember(['owner']), req), { statusCode: 403 });
});

test('commercial middleware requires explicit approval when configured', async t => {
  const user = new Types.ObjectId();
  const req = { user: { _id: user }, params: { orgId: String(new Types.ObjectId()) } };
  t.mock.method(Account, 'findOne', () => ({
    lean: async () => ({ status: 'suspended', members: [{ user, role: 'owner' }] }),
  }));
  await assert.rejects(run(requireBusinessMember(['owner'], { approved: true }), req), { statusCode: 403 });
});

test('admin scope rejects tenant users and admin accounts with a tenant', () => {
  for (const user of [{ role: 'tenant_owner' }, { role: 'admin', tenant: 'tenant' }]) {
    assert.throws(() => requireBusinessAdmin({ user }, {}, () => {}), { statusCode: 403 });
  }
  let authorized = false;
  requireBusinessAdmin({ user: { role: 'admin' } }, {}, () => { authorized = true; });
  assert.equal(authorized, true);
});

test('profile updates ignore privileged data and validate submission requirements', () => {
  assert.deepEqual(policy.profileInput({ registeredName: '  A Hotel ', status: 'approved', tier: 'enterprise', members: [] }), { registeredName: 'A Hotel' });
  assert.throws(() => policy.validateSubmission({ registeredName: 'A Hotel' }), { statusCode: 400 });
  assert.throws(() => policy.profileInput({ email: 'owner@example.com,other@example.com' }), { statusCode: 400 });
});

test('customer response strips team and document secrets', () => {
  const result = policy.accountView({
    _id: 'row', registeredName: 'Hotel', status: 'draft', members: [{ user: 'member' }],
    invitations: [{ tokenHash: 'hash' }],
    documents: [{ _id: 'file', name: 'a.pdf', contentType: 'application/pdf', size: 12, data: Buffer.from('secret') }],
    history: [{ status: 'draft', at: 0, actor: 'private' }],
  }, 'owner');
  assert.equal(result.membershipRole, 'owner');
  assert.equal(result.members, undefined);
  assert.equal(result.invitations, undefined);
  assert.equal(result.documents[0].data, undefined);
  assert.equal(result.history[0].actor, undefined);
});

function requestRouter(router, method, path, user, body) {
  return new Promise((resolve, reject) => {
    const req = { method, url: path, headers: {}, user, body };
    const res = {
      statusCode: 200,
      set() {},
      status(code) { this.statusCode = code; return this; },
      json(result) { resolve({ statusCode: this.statusCode, result }); },
    };
    router.handle(req, res, error => error ? reject(error) : reject(new Error('No matching business route')));
  });
}

test('ordinary account router denies external organizations and rejects tenant administration', async t => {
  const auth = require('../middleware/auth.middleware');
  t.mock.method(auth, 'protect', (req, res, next) => {
    if (!req.user) return next(new (require('../utils/errors').UnauthorizedError)('Sign in'));
    return next();
  });
  const requester = new Types.ObjectId();
  const orgId = new Types.ObjectId();
  t.mock.method(Account, 'findOne', filter => {
    assert.deepEqual(filter, { _id: String(orgId), 'members.user': requester });
    return { lean: async () => null };
  });
  const router = require('../routes/businessAccount.routes');
  await assert.rejects(requestRouter(router, 'GET', `/organizations/${orgId}`), { statusCode: 401 });
  await assert.rejects(requestRouter(router, 'GET', `/organizations/${orgId}`, { _id: requester, role: 'customer' }), { statusCode: 404 });
  await assert.rejects(requestRouter(router, 'GET', `/admin/organizations/${orgId}`, { _id: requester, role: 'tenant_owner', tenant: new Types.ObjectId() }), { statusCode: 403 });
});

test('submission scopes the atomic change to the active manager and latest revision', async t => {
  const directory = require('../services/businessAccountDirectory');
  const org = {
    _id: new Types.ObjectId(), status: 'draft', __v: 7, registeredName: 'Hotel', category: 'Hotels',
    contactName: 'Owner', email: 'owner@example.com', phone: '+2348000000000', address: 'Abuja',
    state: 'FCT', city: 'Abuja',
  };
  const user = new Types.ObjectId();
  t.mock.method(Account, 'findOneAndUpdate', (filter, changes) => {
    assert.deepEqual(filter, { _id: org._id, status: 'draft', __v: 7, members: { $elemMatch: { user, role: { $in: ['owner'] } } } });
    assert.deepEqual(changes.$set, { status: 'pending_verification' });
    assert.deepEqual(changes.$inc, { __v: 1 });
    return { lean: async () => null };
  });
  await assert.rejects(directory.submitAccount({
    businessOrganization: org, businessRole: 'owner', user: { _id: user },
  }), { statusCode: 409 });
});

test('membership eligibility only considers verified, completed business orders for the organization', async t => {
  const Order = require('../models/Order');
  const { verifiedPurchases } = require('../services/businessAccountPurchases');
  const organization = new Types.ObjectId();
  t.mock.method(Order, 'aggregate', async pipeline => {
    const scope = pipeline[0].$match.businessOrganization;
    if (scope instanceof Types.ObjectId) assert.deepEqual(scope, organization);
    else assert.deepEqual(scope, { $type: 'objectId' });
    assert.deepEqual(pipeline[0].$match['businessPaymentReceipts.0'], { $exists: true });
    assert.deepEqual(pipeline[0].$match.paymentStatus, { $in: ['paid', 'partially_refunded'] });
    assert.equal(pipeline[1].$lookup.pipeline[0].$match.status, 'completed');
    assert.deepEqual(pipeline[1].$lookup.let, { orderOrganization: '$businessOrganization' });
    assert.deepEqual(pipeline[1].$lookup.pipeline[0].$match.$expr, { $eq: ['$organization', '$$orderOrganization'] });
    return [{ completedOrders: 1, netCompletedSpend: 1000 }];
  });
  assert.deepEqual(await verifiedPurchases(organization), { completedOrders: 1, netCompletedSpend: 1000, currency: 'NGN' });
  assert.deepEqual(await verifiedPurchases(null), { completedOrders: 1, netCompletedSpend: 1000, currency: 'NGN' });
});

test('verification download selects one authorized attachment as a binary download', async t => {
  const { sendDocument } = require('../services/businessAccountDocuments');
  const accountId = new Types.ObjectId();
  const documentId = new Types.ObjectId();
  const data = Buffer.from('%PDF-1.7');
  const filter = { _id: accountId, members: { $elemMatch: { user: new Types.ObjectId(), role: 'owner' } } };
  t.mock.method(Account, 'findOne', actual => {
    assert.deepEqual(actual, { ...filter, 'documents._id': String(documentId) });
    return {
      schemaLevelProjections(enabled) {
        assert.equal(enabled, false);
        return this;
      },
      select(projection) {
        assert.deepEqual(projection, { documents: { $elemMatch: { _id: documentId } } });
        return { documents: [{ name: 'verification.pdf', contentType: 'application/pdf', data }] };
      },
    };
  });
  let received;
  await sendDocument({ params: { documentId: String(documentId) } }, {
    attachment(name) { assert.equal(name, 'verification.pdf'); },
    set(headers) { assert.equal(headers['X-Content-Type-Options'], 'nosniff'); },
    send(value) { received = value; },
  }, filter);
  assert.strictEqual(received, data);
});

test('review queue combines status and literal directory search before sorting and pagination', async (t) => {
  const { listForReview } = require('../services/businessAccountDirectory');
  const chain = {};
  for (const method of ['select', 'sort', 'skip', 'limit']) chain[method] = t.mock.fn(() => chain);
  chain.lean = async () => [];
  const find = t.mock.method(Account, 'find', () => chain);
  const count = t.mock.method(Account, 'countDocuments', async () => 51);
  const result = await listForReview({ status: 'under_review', q: 'RC+12', sort: 'oldest', page: '2', limit: '25' });
  const [filter] = find.mock.calls[0].arguments;
  assert.equal(filter.status, 'under_review');
  assert.ok(filter.$or.find(clause => clause.cacNumber)?.cacNumber.test('RC+12'));
  assert.ok(!filter.$or.find(clause => clause.cacNumber)?.cacNumber.test('RCC12'));
  for (const key of ['contactName', 'phone', 'city', 'state']) assert.ok(filter.$or.some(clause => key in clause));
  assert.deepEqual(count.mock.calls[0].arguments, [filter]);
  assert.deepEqual(chain.sort.mock.calls[0].arguments, [{ createdAt: 1, _id: 1 }]);
  assert.deepEqual(chain.skip.mock.calls[0].arguments, [25]);
  assert.equal(result.pagination.total, 51);
  await assert.rejects(listForReview({ sort: { updatedAt: -1 } }), { statusCode: 400 });
});
