'use strict';
// Staff order-line editing on procurement requests: product / section / note
// lines, inline edits, removal (which drops the line's sourcing draft) and
// reordering. Sections and notes are presentation only — never quoted.
//
// Run: node --test __tests__/businessRequestLines.test.js

const { test } = require('node:test');
const assert = require('node:assert/strict');
const BusinessRequest = require('../models/BusinessRequest');
const Sourcing = require('../models/businessSourcing');
const routes = require('../routes/businessRequest.routes');
const { normalizeLine, validateSubmission } = require('../services/businessRequest.service');
const { calculateQuote } = require('../services/businessCommercePricing');

const id = '507f1f77bcf86cd799439011';
const [section, product, note] = ['507f1f77bcf86cd799439021', '507f1f77bcf86cd799439022', '507f1f77bcf86cd799439023'];

function harness(t, { status = 'under_review', sourced = false } = {}) {
  const request = {
    _id: id, organization: id, status, revision: 4, title: 'Bar restock', deliveryAddress: 'Abuja', attachments: [],
    items: [
      { _id: section, lineType: 'section', name: 'Syrups' },
      { _id: product, lineType: 'product', name: 'Monin Caramel Syrup', quantity: 2, unit: 'bottle' },
      { _id: note, lineType: 'note', name: 'Deliver chilled' },
    ],
  };
  const chain = result => {
    const c = { select: () => c, populate: () => c, lean: async () => result };
    return c;
  };
  t.mock.method(BusinessRequest, 'findOne', () => chain(request));
  const writes = [];
  t.mock.method(BusinessRequest, 'findOneAndUpdate', (filter, change) => {
    writes.push({ filter, change });
    return { select: () => ({ lean: async () => ({ ...request, items: change.$set.items }) }) };
  });
  const sourcingDeletes = [];
  t.mock.method(Sourcing, 'exists', async () => (sourced ? { _id: id } : null));
  t.mock.method(Sourcing, 'deleteMany', async filter => { sourcingDeletes.push(filter); return { deletedCount: 1 }; });
  const res = { status(code) { this.code = code; return this; }, json(payload) { this.payload = payload; } };
  const req = (params, body) => ({ params: { requestId: id, ...params }, body, user: { _id: id, role: 'admin' } });
  return { request, writes, sourcingDeletes, res, req };
}

test('sections and notes normalise to text-only lines; products still need a quantity', () => {
  assert.deepEqual(normalizeLine({ lineType: 'section', name: '  Syrups ', quantity: 9 }), { lineType: 'section', name: 'Syrups' });
  assert.throws(() => normalizeLine({ lineType: 'note', name: '   ' }), /Enter the note text/);
  assert.throws(() => normalizeLine({ lineType: 'heading', name: 'x' }), /product, section or note/);
  assert.throws(() => normalizeLine({ name: 'Tonic' }), /whole quantity/);
});

test('a request with only sections and notes is not submittable', () => {
  assert.throws(() => validateSubmission({ title: 't', deliveryAddress: 'a', items: [{ lineType: 'section', name: 'Syrups' }] }),
    /Add products or upload your list/);
});

test('quotations only price product lines', () => {
  const request = { allowPartial: true, items: [
    { _id: section, lineType: 'section', name: 'Syrups' },
    { _id: product, name: 'Monin Caramel Syrup', quantity: 2 },
  ] };
  const validUntil = new Date(Date.now() + 86_400_000).toISOString();
  assert.throws(() => calculateQuote(request, { validUntil, lines: [{ requestItem: section, quantity: 1, unitPrice: 10 }] }),
    /outside the request/);
  const quote = calculateQuote(request, { validUntil, lines: [{ requestItem: product, quantity: 2, unitPrice: 5000 }] });
  assert.equal(quote.lines.length, 1);
});

test('editing a section changes only its text', async t => {
  const { writes, res, req } = harness(t);
  await routes.__test.editLine(req({ itemId: section }, { name: 'Coffee syrups', quantity: 50 }), res);
  assert.equal(writes[0].filter.revision, 4);
  assert.deepEqual(writes[0].change.$set.items[0], { _id: section, lineType: 'section', name: 'Coffee syrups' });
  assert.match(JSON.stringify(writes[0].change), /Request line edited by staff/);
});

test('an unsourced product line can be re-quantified; a sourced one cannot', async t => {
  const open = harness(t);
  await routes.__test.editLine(open.req({ itemId: product }, { quantity: 6 }), open.res);
  assert.equal(open.writes[0].change.$set.items[1].quantity, 6);
  await assert.rejects(routes.__test.editLine(open.req({ itemId: product }, { quantity: 0 }), open.res), /whole quantity/);
});

test('a sourced product line keeps its quantity', async t => {
  const { writes, res, req } = harness(t, { sourced: true });
  await assert.rejects(routes.__test.editLine(req({ itemId: product }, { quantity: 6 }), res), /already sourced/);
  assert.equal(writes.length, 0);
});

test('removing a line drops it and its sourcing draft', async t => {
  const { writes, sourcingDeletes, res, req } = harness(t);
  await routes.__test.removeLine(req({ itemId: product }), res);
  assert.deepEqual(writes[0].change.$set.items.map(line => String(line._id)), [section, note]);
  assert.deepEqual(sourcingDeletes, [{ request: id, itemId: product }]);
});

test('reordering needs every line exactly once', async t => {
  const { writes, res, req } = harness(t);
  await assert.rejects(routes.__test.reorderLines(req({}, { order: [note, section] }), res), /every request line exactly once/);
  await assert.rejects(routes.__test.reorderLines(req({}, { order: [note, note, section] }), res), /every request line exactly once/);
  await routes.__test.reorderLines(req({}, { order: [note, product, section] }), res);
  assert.deepEqual(writes[0].change.$set.items.map(line => String(line._id)), [note, product, section]);
});

test('lines are locked once the request leaves the sourcing stages', async t => {
  const { writes, res, req } = harness(t, { status: 'quotation_accepted' });
  await assert.rejects(routes.__test.removeLine(req({ itemId: note }), res), /no longer accepting line changes/);
  await assert.rejects(routes.__test.reorderLines(req({}, { order: [note, product, section] }), res), /no longer accepting line changes/);
  assert.equal(writes.length, 0);
});

test('a quoted name renames the quote line and keeps what was requested', () => {
  const request = { allowPartial: true, items: [
    { _id: product, name: 'Monin syrup', quantity: 2, product: '507f1f77bcf86cd799439099', allowAlternatives: true },
  ] };
  const validUntil = new Date(Date.now() + 86_400_000).toISOString();
  const line = { requestItem: product, quantity: 2, unitPrice: 5000 };
  const [renamed] = calculateQuote(request, { validUntil, lines: [{ ...line, quotedName: '  Monin Caramel Syrup 70cl ' }] }).lines;
  assert.equal(renamed.productName, 'Monin Caramel Syrup 70cl');
  assert.equal(renamed.requestedName, 'Monin syrup');
  assert.equal(renamed.productId, undefined, 'a renamed line no longer claims the original catalogue product');
  assert.equal(renamed.substitution, undefined);

  const [same] = calculateQuote(request, { validUntil, lines: [{ ...line, quotedName: 'monin SYRUP' }] }).lines;
  assert.equal(same.productName, 'Monin syrup');
  assert.equal(same.requestedName, undefined);

  const [swapped] = calculateQuote(request, { validUntil, lines: [{ ...line, quotedName: 'Ignored',
    substitution: { productName: 'Monin Vanilla Syrup' } }] }).lines;
  assert.equal(swapped.productName, 'Monin syrup', 'a catalogue substitution takes precedence over a quoted name');
  assert.equal(swapped.substitution.productName, 'Monin Vanilla Syrup');
});
