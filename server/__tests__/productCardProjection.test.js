const test = require('node:test');
const assert = require('node:assert/strict');
const { projectProducts } = require('../services/product.service');

test('fields=card keeps the flavour notes the storefront card shows as taste tags', () => {
  const [card] = projectProducts([{
    _id: 'p1',
    name: 'Glenfiddich 12',
    flavorProfile: ['fruity', 'oak'],
    tastingNotes: { palate: ['pear'] },
    description: 'long form',
  }], 'card');
  assert.deepEqual(card.flavorProfile, ['fruity', 'oak']);
  assert.equal(card.tastingNotes, undefined);
  assert.equal(card.description, undefined);
});
