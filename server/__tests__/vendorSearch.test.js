const test = require('node:test');
const assert = require('node:assert/strict');
const Vendor = require('../models/Vendor');
const { searchVendors } = require('../controllers/vendor.controller');

function search(query) {
  return new Promise((resolve, reject) =>
    searchVendors(
      { query, user: { tenant: 'tenant-a' } },
      { status() { return this; }, json: resolve },
      reject,
    ),
  );
}

test('paged browse returns later active vendors in the current tenant', async (t) => {
  const vendors = [{ _id: '21' }, { _id: '22' }, { _id: '23' }];
  const cursor = {
    sort: (sort) => { assert.deepEqual(sort, { name: 1, _id: 1 }); return cursor; },
    skip: (skip) => { assert.equal(skip, 2); return cursor; },
    limit: (limit) => { assert.equal(limit, 3); return cursor; },
    select: () => cursor,
    lean: async () => vendors,
  };
  t.mock.method(Vendor, 'find', (filter) => {
    assert.deepEqual(filter, { tenant: 'tenant-a', isActive: true });
    return cursor;
  });
  const result = await search({ q: '', page: '2', limit: '2' });
  assert.deepEqual(result.vendors, vendors.slice(0, 2));
  assert.equal(result.hasMore, true);
});

test('paged search treats punctuation literally and matches contact names', async (t) => {
  const cursor = {
    sort: () => cursor,
    skip: () => cursor,
    limit: () => cursor,
    select: () => cursor,
    lean: async () => [{ _id: 'older-contact' }],
  };
  t.mock.method(Vendor, 'find', (filter) => {
    assert.equal(filter.tenant, 'tenant-a');
    assert.equal(filter.isActive, true);
    const name = filter.$and[0].$or.find((clause) => clause.name).name.$regex;
    const contact = filter.$and[1].$or.find((clause) => clause['contactPerson.name'])['contactPerson.name'].$regex;
    assert.ok(name.test('A+B Holdings'));
    assert.equal(name.test('AAAB Holdings'), false);
    assert.ok(contact.test('Ada Okafor'));
    return cursor;
  });
  const result = await search({ q: 'A+B Ada', page: '1' });
  assert.deepEqual(result.vendors.map((vendor) => vendor._id), ['older-contact']);
  assert.equal(result.hasMore, false);
});
