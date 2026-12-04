'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

test('pasted list survives without AI and extracts explicit quantities for review', async () => {
  const { pastedAttachment, suggestItems } = require('../services/businessRequestAttachments');
  assert.throws(() => pastedAttachment('  '), /paste/i);
  assert.throws(() => pastedAttachment('x'.repeat(24001)), /24,000/);
  const file = pastedAttachment('12 cases Malta\nWater — 6 bottles\nAsk about juice');
  assert.equal(file.contentType, 'text/plain');
  assert.equal(file.data.toString(), '12 cases Malta\nWater — 6 bottles\nAsk about juice');
  assert.deepEqual((await suggestItems(file, { apiKey: '' })).map(({ name, quantity, unit }) => ({ name, quantity, unit })), [
    { name: 'Malta', quantity: 12, unit: 'case' },
    { name: 'Water', quantity: 6, unit: 'bottle' },
  ]);
});

test('catalogue matches classify unique exact, possible and external rows without silently attaching product IDs', async () => {
  const { classifyCatalogueItems } = require('../services/businessRequestCatalogue');
  const results = classifyCatalogueItems([
    { name: 'MALTA GOLD' }, { name: 'Sparkling Water' }, { name: 'New Hibiscus Wine' },
  ], [
    { _id: 'malta', name: 'Malta Gold', slug: 'malta-gold', images: [{ url: '/malta.png' }] },
    { _id: 'water', name: 'Sparkling Water Lime', slug: 'sparkling-water-lime' },
  ]);
  assert.deepEqual(results.map(item => item.match.status), ['exact', 'possible', 'external']);
  assert.deepEqual(results[0].match.candidates[0], { product: 'malta', name: 'Malta Gold', image: '/malta.png' });
  assert.equal(results[0].product, undefined);
});

test('pasted attachment preserves the original in an organization-scoped draft without returning its bytes', async (t) => {
  const Request = require('../models/BusinessRequest');
  const router = require('../routes/businessRequest.routes');
  const orgId = '000000000000000000000001';
  const requestId = '000000000000000000000002';
  const text = 'Water restocking list, quantity to be confirmed';
  const endpoint = router.stack.find(layer => layer.route?.path === '/organizations/:orgId/requests/:requestId/attachments/text');
  t.mock.method(Request, 'findOne', () => ({ select: () => ({ lean: async () => ({ status: 'draft' }) }) }));
  const write = t.mock.method(Request, 'updateOne', async () => ({ modifiedCount: 1 }));
  const req = { businessOrganization: { _id: orgId }, params: { requestId, orgId: 'different' }, body: { text } };
  const res = { status: t.mock.fn(() => res), json: t.mock.fn() };
  const key = process.env.ANTHROPIC_API_KEY;
  delete process.env.ANTHROPIC_API_KEY;
  try {
    await endpoint.route.stack.at(-1).handle(req, res);
  } finally {
    if (key !== undefined) process.env.ANTHROPIC_API_KEY = key;
  }
  const [filter, change] = write.mock.calls[0].arguments;
  assert.equal(filter.organization, orgId);
  assert.equal(filter.status, 'draft');
  assert.equal(change.$push.attachments.data.toString(), text);
  assert.equal(res.status.mock.calls[0].arguments[0], 201);
  const payload = res.json.mock.calls[0].arguments[0].data;
  assert.equal(payload.attachment.data, undefined);
  assert.deepEqual(payload.items, []);
});

test('saving a catalogue line stores the approved product name and its primary image', async (t) => {
  const Product = require('../models/Product');
  const Request = require('../models/BusinessRequest');
  const router = require('../routes/businessRequest.routes');
  const endpoint = router.stack.find(layer => layer.route?.path === '/organizations/:orgId/requests' && layer.route.methods.post);
  const productId = '000000000000000000000001';
  const find = t.mock.method(Product, 'find', () => ({ select: () => ({
    lean: async () => [{ _id: productId, name: 'Malta', images: [{ url: '/alt.png' }, { url: '/primary.png', isPrimary: true }] }],
  }) }));
  const create = t.mock.method(Request, 'create', async fields => ({ toObject: () => fields }));
  const req = {
    businessOrganization: { _id: 'organization' }, user: { _id: 'customer' },
    body: { title: 'Restock', items: [{ product: productId, name: 'Ignored name', quantity: 2, image: 'https://example.org/fake' }] },
  };
  const res = { status: () => res, json: t.mock.fn() };
  await endpoint.route.stack.at(-1).handle(req, res);
  assert.equal(find.mock.calls[0].arguments[0].status, 'approved');
  assert.equal(find.mock.calls[0].arguments[0].isPublished, true);
  const [item] = create.mock.calls[0].arguments[0].items;
  assert.equal(item.name, 'Malta');
  assert.equal(item.image, '/primary.png');
});

test('older procurement lines use the public catalogue photo without replacing saved photos', async (t) => {
  const Product = require('../models/Product');
  const { fillMissingCatalogueImages } = require('../services/businessRequestCatalogue');
  const find = t.mock.method(Product, 'find', () => ({
    select: () => ({ lean: async () => [{ _id: 'old', images: [{ url: '/old.png', isPrimary: true }] }] }),
  }));
  const items = [{ product: 'old' }, { product: 'saved', image: '/saved.png' }, { name: 'Custom' }];
  assert.deepEqual(await fillMissingCatalogueImages(items), [{ product: 'old', image: '/old.png' }, ...items.slice(1)]);
  assert.deepEqual(find.mock.calls[0].arguments[0]._id, { $in: ['old'] });
  assert.equal(find.mock.calls[0].arguments[0].isPublished, true);
});

test('rescans only the selected organization draft attachment without saving another copy', async (t) => {
  const Request = require('../models/BusinessRequest');
  const Product = require('../models/Product');
  const router = require('../routes/businessRequest.routes');
  const endpoint = router.stack.find(layer => layer.route?.path === '/organizations/:orgId/requests/:requestId/attachments/:attachmentId/scan');
  const organization = '000000000000000000000001';
  const requestId = '000000000000000000000002';
  const attachmentId = '000000000000000000000003';
  const file = { _id: attachmentId, name: 'list.csv', contentType: 'text/csv', size: 20, data: Buffer.from('Product,Qty\nTonic,4') };
  const find = t.mock.method(Request, 'findOne', () => ({
    schemaLevelProjections: async () => ({ attachments: [file] }),
  }));
  t.mock.method(Product, 'find', () => ({
    select: () => ({ limit: () => ({ maxTimeMS: () => ({ populate: () => ({ lean: async () => [] }) }) }) }),
  }));
  const write = t.mock.method(Request, 'updateOne', async () => ({}));
  const req = { businessOrganization: { _id: organization }, params: { requestId, attachmentId, orgId: 'different' } };
  const res = { status: t.mock.fn(() => res), json: t.mock.fn() };
  const handler = endpoint.route.stack.at(-1).handle;
  await handler(req, res);

  const [scope, projection] = find.mock.calls[0].arguments;
  assert.equal(scope.organization, organization);
  assert.equal(scope._id, requestId);
  assert.equal(scope.status, 'draft');
  assert.equal(String(projection.attachments.$elemMatch._id), attachmentId);
  assert.equal(write.mock.calls.length, 0);
  const result = res.json.mock.calls[0].arguments[0].data;
  assert.equal(result.attachment._id, attachmentId);
  assert.equal(result.attachment.data, undefined);
  assert.equal(result.items[0].quantity, 4);

  find.mock.mockImplementation(() => ({ schemaLevelProjections: async () => null }));
  await assert.rejects(handler(req, res), /Attachment not found in this draft/);
});
