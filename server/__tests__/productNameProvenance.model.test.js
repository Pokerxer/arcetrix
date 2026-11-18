// server/__tests__/productNameProvenance.model.test.js
//
// Provenance fields on the two catalogue models (spec 2026-11-17):
//   Product.submittedName / Product.nameAliases / SubProduct.tenantLabel.
//
// Mongoose 9 compatibility note: array paths expose the embedded element type
// via `embeddedSchemaType` (the legacy `caster` accessor is gone), and
// array-form `maxlength: [200, 'msg']` is preserved verbatim on the path
// options — so the limit is asserted from whichever form the option takes.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Product = require('../models/Product');
const SubProduct = require('../models/SubProduct');

function assertMaxlength200(options) {
  const maxlength = options.maxlength;
  if (Array.isArray(maxlength)) {
    assert.equal(maxlength[0], 200);
  } else {
    assert.equal(maxlength, 200);
  }
}

test('Product carries rename provenance fields', () => {
  const submitted = Product.schema.path('submittedName');
  const aliases = Product.schema.path('nameAliases');
  assert.ok(submitted, 'submittedName exists');
  assert.ok(aliases, 'nameAliases exists');
  assertMaxlength200(submitted.options);
  const caster = aliases.caster || aliases.embeddedSchemaType;
  assert.ok(caster, 'nameAliases has an embedded element type');
  assertMaxlength200(caster.options);
});

test('SubProduct.tenantLabel defaults to null (follow canonical name)', () => {
  const label = SubProduct.schema.path('tenantLabel');
  assert.ok(label, 'tenantLabel exists');
  assertMaxlength200(label.options);
  assert.equal(label.options.default, null);
});
