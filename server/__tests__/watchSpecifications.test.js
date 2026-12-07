const test = require('node:test');
const assert = require('node:assert/strict');
const { fieldsFor, cleanSpecifications, allFields } = require('../utils/businessSpecifications');
const Product = require('../models/Product');

const WATCH_FIELDS = ['reference', 'movement', 'caliber', 'caseSize', 'caseMaterial',
  'caseThickness', 'dialColor', 'crystal', 'waterResistance', 'strapMaterial',
  'claspType', 'powerReserve', 'functions', 'warranty', 'boxAndPapers', 'condition'];

test('watches use their own specification fields, in order', () => {
  assert.deepEqual(fieldsFor('fashion_watch'), WATCH_FIELDS);
});

test('types without an override keep their industry fields', () => {
  assert.ok(fieldsFor('fashion_dress').includes('fit'));
  assert.ok(!fieldsFor('fashion_dress').includes('movement'));
  assert.ok(fieldsFor('home_furniture').includes('material'));
  assert.deepEqual(fieldsFor('whisky'), []);
  assert.deepEqual(fieldsFor(undefined), []);
});

test('the Product schema knows every watch field', () => {
  for (const field of WATCH_FIELDS) assert.ok(allFields.includes(field), field);
});

test('watch specifications are cleaned and clothing keys dropped', () => {
  const out = cleanSpecifications({
    reference: ' 126610LN ', movement: '<b>Automatic</b>', caseSize: '41 mm',
    fit: 'Slim', admin: 'true', waterResistance: 300,
  }, 'fashion_watch');
  assert.deepEqual(out, { reference: '126610LN', movement: 'Automatic', caseSize: '41 mm' });
});

test('a watch Product keeps its specifications', () => {
  const product = new Product({ name: 'Diver 41', type: 'fashion_watch',
    specifications: { movement: 'Automatic', warranty: '2 years' } });
  const specs = product.toObject().specifications;
  assert.equal(specs.movement, 'Automatic');
  assert.equal(specs.warranty, '2 years');
});
