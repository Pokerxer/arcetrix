'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeRequest, canManageStatus, validateSubmission, publicRequest,
} = require('../services/businessRequest.service');

test('custom items can be requested with no catalogue ID and client authority is ignored', () => {
  const input = normalizeRequest({
    title: 'Hotel restock', status: 'payment_confirmed', organization: 'foreign',
    items: [{ name: 'Special vintage', quantity: 3, unit: 'case', cost: 400 }],
  });
  assert.equal(input.title, 'Hotel restock');
  assert.equal(input.items[0].name, 'Special vintage');
  assert.equal(input.items[0].quantity, 3);
  for (const key of ['status', 'organization']) assert.equal(input[key], undefined);
  assert.equal(input.items[0].cost, undefined);
});

test('submission needs customer-reviewed items or a saved source list', () => {
  assert.throws(() => validateSubmission({ title: 'Restock', items: [] }), /list/i);
  assert.doesNotThrow(() => validateSubmission({
    title: 'Restock', deliveryAddress: 'Abuja', items: [{ name: 'Water', quantity: 5 }],
  }));
});

test('operational updates cannot manufacture payment or jump fulfilment steps', () => {
  assert.equal(canManageStatus('submitted', 'under_review'), true);
  assert.equal(canManageStatus('under_review', 'payment_confirmed'), false);
  assert.equal(canManageStatus('quotation_accepted', 'procurement_in_progress'), false);
  assert.equal(canManageStatus('payment_confirmed', 'procurement_in_progress'), true);
  assert.equal(canManageStatus('procurement_in_progress', 'delivered'), false);
});

test('customer projection hides internal status notes and staff identities', () => {
  const shown = publicRequest({ title: 'List', statusHistory: [{ status: 'under_review', at: 1, actor: 'staff', note: 'private' }] });
  assert.deepEqual(shown.statusHistory, [{ status: 'under_review', at: 1 }]);
});

test('customer request reads scope the persisted lookup to the authenticated organization', async (t) => {
  const model = require('../models/BusinessRequest');
  const router = require('../routes/businessRequest.routes');
  const endpoint = router.stack.find(layer => (
    layer.route?.path === '/organizations/:orgId/requests/:requestId' && layer.route.methods.get
  ));
  const scopedOrg = '000000000000000000000001';
  const requestId = '000000000000000000000002';
  const lookup = t.mock.method(model, 'findOne', () => ({
    select: () => ({ lean: async () => null }),
  }));
  const handler = endpoint.route.stack.at(-1).handle;
  await assert.rejects(() => handler({
    businessOrganization: { _id: scopedOrg },
    params: { orgId: '000000000000000000000003', requestId },
  }, {}), { statusCode: 404 });
  assert.deepEqual(lookup.mock.calls[0].arguments[0], { _id: requestId, organization: scopedOrg });
});

test('attachment reads fetch one scoped array member instead of returning data in the request payload', async (t) => {
  const model = require('../models/BusinessRequest');
  const router = require('../routes/businessRequest.routes');
  const endpoint = router.stack.find(layer => (
    layer.route?.path === '/organizations/:orgId/requests/:requestId/attachments/:attachmentId'
  ));
  const ids = ['000000000000000000000001', '000000000000000000000002', '000000000000000000000003'];
  const bytes = Buffer.from('Product,Quantity');
  const lookup = t.mock.method(model, 'findOne', () => ({
    schemaLevelProjections: async () => ({ attachments: [{ name: 'list.csv', contentType: 'text/csv', data: bytes }] }),
  }));
  const res = { attachment: () => res, set: () => res, send: t.mock.fn() };
  await endpoint.route.stack.at(-1).handle({
    businessOrganization: { _id: ids[0] },
    params: { requestId: ids[1], attachmentId: ids[2] },
  }, res);
  const [[filter, projection]] = lookup.mock.calls.map(call => call.arguments);
  assert.equal(filter.organization, ids[0]);
  assert.equal(String(filter['attachments._id']), ids[2]);
  assert.equal(String(projection.attachments.$elemMatch._id), ids[2]);
  assert.equal(res.send.mock.calls[0].arguments[0], bytes);
});

test('recognizable spreadsheet columns import as reviewable rows without an AI provider', () => {
  const { parseSpreadsheetLines } = require('../services/businessRequestAttachments');
  assert.deepEqual(parseSpreadsheetLines('Product name,Qty,Pack size,Unit,Brand\n"Sparkling water, lime",12,33cl,case,House\nJuice,unknown,1L,case,House'), [{
    name: 'Sparkling water, lime', quantity: 12, size: '33cl', unit: 'case', brand: 'House', allowAlternatives: false,
  }]);
  assert.deepEqual(parseSpreadsheetLines('Heading without an item list\nDelivery charges,1000'), []);
});

test('admin all-status filter includes submitted work and excludes drafts', async (t) => {
  const BusinessRequest = require('../models/BusinessRequest');
  const router = require('../routes/businessRequest.routes');
  const endpoint = router.stack.find(layer => layer.route?.path === '/admin/requests' && layer.route.methods.get);
  const chain = {
    select: () => chain, sort: () => chain, skip: () => chain,
    limit: () => chain, populate: () => chain, lean: async () => [],
  };
  t.mock.method(BusinessRequest, 'find', () => chain);
  t.mock.method(BusinessRequest, 'aggregate', async () => []);
  const count = t.mock.method(BusinessRequest, 'countDocuments', async () => 0);
  await endpoint.route.stack.at(-1).handle({ query: { status: '', page: '1', limit: '25' } }, { json() {} });
  assert.deepEqual(count.mock.calls[0].arguments[0].status, { $ne: 'draft' });
  await endpoint.route.stack.at(-1).handle({ query: { status: 'submitted' } }, { json() {} });
  assert.equal(count.mock.calls[1].arguments[0].status, 'submitted');
});

test('dashboard actions scope requests and quotations to the same business and exclude expired offers', async (t) => {
  const { Types } = require('mongoose');
  const Quote = require('../models/WhatsAppQuotation');
  const { dashboardActions } = require('../services/businessDashboardActions');
  const organization = new Types.ObjectId();
  const now = new Date('2026-11-26T14:00:00.000Z');
  const aggregate = t.mock.method(Quote, 'aggregate', async () => [{
    counts: [{ _id: 'payments', total: 4 }],
    quotes: [],
    payments: [{ _id: 'quote-id', request: 'request-id', amount: 12500, record: { title: 'Venue restock' }, unrelated: 'private' }],
  }]);
  const result = await dashboardActions(organization, now);
  const [pipeline] = aggregate.mock.calls[0].arguments;
  assert.equal(pipeline[0].$match['business.organization'], organization);
  assert.equal(pipeline[0].$match.$or[0]['business.validUntil'].$gt, now);
  assert.equal(pipeline[2].$lookup.pipeline[0].$match.organization, organization);
  assert.deepEqual(pipeline[2].$lookup.pipeline[0].$match.$or[1].$expr.$and[1], { $eq: ['$acceptedQuote', '$$quoteId'] });
  assert.deepEqual(result, {
    quotes: { total: 0, items: [] },
    payments: { total: 4, items: [{ quote: 'quote-id', request: 'request-id', amount: 12500, title: 'Venue restock' }] },
  });
});

test('request stage and literal product-name search stay scoped to the customer organisation', async (t) => {
  const BusinessRequest = require('../models/BusinessRequest');
  const router = require('../routes/businessRequest.routes');
  const endpoint = router.stack.find(layer => layer.route?.path === '/organizations/:orgId/requests' && layer.route.methods.get);
  const chain = { select: () => chain, sort: () => chain, skip: () => chain, limit: () => chain, lean: async () => [] };
  const find = t.mock.method(BusinessRequest, 'find', () => chain);
  t.mock.method(BusinessRequest, 'countDocuments', async () => 0);
  await endpoint.route.stack.at(-1).handle({
    businessOrganization: { _id: 'member-org' },
    query: { stage: 'payments', q: 'Gin (Dry)', template: 'false', organization: 'another-org' },
  }, { json() {} });
  const [filter] = find.mock.calls[0].arguments;
  assert.equal(filter.organization, 'member-org');
  assert.deepEqual(filter.status, { $in: ['quotation_accepted', 'awaiting_payment', 'partially_paid'] });
  assert.deepEqual(filter.$or[1], { 'items.name': { $regex: 'Gin \\(Dry\\)', $options: 'i' } });
});

test('the dashboard delivery preview limits the organization query and returns only tracking metadata', async (t) => {
  const BusinessRequest = require('../models/BusinessRequest');
  const { recentDeliveries } = require('../services/businessRequestOverview');
  const source = {
    _id: 'local-request', title: 'Bar restock', status: 'out_for_delivery', deliveryDate: '2026-12-04',
    updatedAt: '2026-12-03', deliveryAddress: 'Private address', notes: 'Private notes',
  };
  const query = {
    select: t.mock.fn(() => query), sort: t.mock.fn(() => query),
    limit: t.mock.fn(() => query), lean: async () => [source],
  };
  const find = t.mock.method(BusinessRequest, 'find', () => query);
  const rows = await recentDeliveries('member-org');
  assert.deepEqual(find.mock.calls[0].arguments[0], {
    organization: 'member-org', status: { $in: ['ready_for_dispatch', 'out_for_delivery', 'partially_delivered'] },
    isTemplate: { $ne: true },
  });
  assert.deepEqual(query.limit.mock.calls[0].arguments, [3]);
  assert.deepEqual(rows, [{
    _id: 'local-request', title: 'Bar restock', status: 'out_for_delivery',
    deliveryDate: '2026-12-04', updatedAt: '2026-12-03',
  }]);
});

test('admin request stages narrow the submitted queue and search product names before pagination', async (t) => {
  const BusinessRequest = require('../models/BusinessRequest');
  const router = require('../routes/businessRequest.routes');
  const endpoint = router.stack.find(layer => layer.route?.path === '/admin/requests' && layer.route.methods.get);
  const chain = { select: () => chain, sort: () => chain, skip: () => chain, limit: () => chain, populate: () => chain, lean: async () => [] };
  const find = t.mock.method(BusinessRequest, 'find', () => chain);
  const count = t.mock.method(BusinessRequest, 'countDocuments', async () => 0);
  t.mock.method(BusinessRequest, 'aggregate', async () => []);
  t.mock.method(require('../models/BusinessAccount'), 'find', () => ({ select: () => ({ limit: () => ({ lean: async () => [] }) }) }));
  const handle = endpoint.route.stack.at(-1).handle;
  const query = { stage: 'sourcing', q: 'Gin (Dry)', recurring: 'true' };
  await handle({ query }, { json() {} });
  const [filter] = find.mock.calls[0].arguments;
  assert.deepEqual(filter.status, { $in: ['sourcing_in_progress', 'awaiting_supplier_quotations', 'quotation_being_prepared', 'revision_requested'] });
  assert.deepEqual(filter['recurrence.frequency'], { $exists: true });
  assert.deepEqual(filter.$or[1], { 'items.name': { $regex: 'Gin \\(Dry\\)', $options: 'i' } });
  assert.equal(filter.isTemplate.$ne, true);
  assert.deepEqual(count.mock.calls[0].arguments[0], filter);
  await handle({ query: { ...query, status: 'submitted' } }, { json() {} });
  assert.equal(find.mock.calls[1].arguments[0].status, 'submitted');
  await handle({ query: { stage: 'drafts' } }, { json() {} });
  assert.deepEqual(find.mock.calls[2].arguments[0].status, { $ne: 'draft' });
});

test('every staff-visible request status belongs to exactly one admin stage tab', async (t) => {
  const BusinessRequest = require('../models/BusinessRequest');
  const router = require('../routes/businessRequest.routes');
  const endpoint = router.stack.find(layer => layer.route?.path === '/admin/requests' && layer.route.methods.get);
  const chain = { select: () => chain, sort: () => chain, skip: () => chain, limit: () => chain, populate: () => chain, lean: async () => [] };
  t.mock.method(BusinessRequest, 'countDocuments', async () => 0);
  t.mock.method(BusinessRequest, 'aggregate', async () => []);
  const find = t.mock.method(BusinessRequest, 'find', () => chain);
  const stages = ['review', 'sourcing', 'quotations', 'payments', 'procurement', 'deliveries', 'closed'];
  const seen = [];
  for (const stage of stages) {
    await endpoint.route.stack.at(-1).handle({ query: { stage } }, { json() {} });
    seen.push(...find.mock.calls.at(-1).arguments[0].status.$in);
  }
  const statuses = BusinessRequest.schema.path('status').enumValues.filter(status => status !== 'draft');
  assert.deepEqual([...seen].sort(), [...statuses].sort());
});

test('admin request search also matches the business name and returns stage counts for the same search', async (t) => {
  const BusinessRequest = require('../models/BusinessRequest');
  const BusinessAccount = require('../models/BusinessAccount');
  const router = require('../routes/businessRequest.routes');
  const endpoint = router.stack.find(layer => layer.route?.path === '/admin/requests' && layer.route.methods.get);
  const selected = [];
  const chain = { select: (fields) => { selected.push(fields); return chain; }, sort: () => chain, skip: () => chain, limit: () => chain, populate: () => chain, lean: async () => [] };
  const find = t.mock.method(BusinessRequest, 'find', () => chain);
  t.mock.method(BusinessRequest, 'countDocuments', async () => 3);
  const aggregate = t.mock.method(BusinessRequest, 'aggregate', async () => [
    { _id: 'submitted', count: 2 }, { _id: 'revision_requested', count: 1 }, { _id: 'payment_confirmed', count: 4 }, { _id: 'cancelled', count: 5 },
  ]);
  const accounts = t.mock.method(BusinessAccount, 'find', () => ({ select: () => ({ limit: () => ({ lean: async () => [{ _id: 'hotel-id' }] }) }) }));
  let body;
  await endpoint.route.stack.at(-1).handle({ query: { q: 'Transcorp', stage: 'review', recurring: 'true' } }, { json(value) { body = value; } });
  assert.deepEqual(accounts.mock.calls[0].arguments[0].$or[0], { registeredName: { $regex: 'Transcorp', $options: 'i' } });
  const [filter] = find.mock.calls[0].arguments;
  assert.deepEqual(filter.$or[2], { organization: { $in: ['hotel-id'] } });
  assert.doesNotMatch(selected[0], /statusHistory|attachments|notes/);
  const [pipeline] = aggregate.mock.calls[0].arguments;
  assert.equal(pipeline[0].$match.$or, filter.$or);
  assert.deepEqual(pipeline[0].$match['recurrence.frequency'], { $exists: true });
  assert.deepEqual(pipeline[0].$match.status, { $ne: 'draft' });
  assert.deepEqual(body.stageCounts, { all: 12, review: 2, sourcing: 1, quotations: 0, payments: 0, procurement: 4, deliveries: 0, closed: 5 });
});

test('customer request lists keep their full projection and never carry staff stage counts', async (t) => {
  const BusinessRequest = require('../models/BusinessRequest');
  const router = require('../routes/businessRequest.routes');
  const endpoint = router.stack.find(layer => layer.route?.path === '/organizations/:orgId/requests' && layer.route.methods.get);
  const chain = { select: () => chain, sort: () => chain, skip: () => chain, limit: () => chain, lean: async () => [] };
  t.mock.method(BusinessRequest, 'find', () => chain);
  t.mock.method(BusinessRequest, 'countDocuments', async () => 0);
  const aggregate = t.mock.method(BusinessRequest, 'aggregate', async () => []);
  let body;
  await endpoint.route.stack.at(-1).handle({ businessOrganization: { _id: 'member-org' }, query: { q: 'Hotel' } }, { json(value) { body = value; } });
  assert.equal(aggregate.mock.callCount(), 0);
  assert.equal(body.stageCounts, undefined);
});
