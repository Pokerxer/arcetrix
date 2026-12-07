'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { nameMatchScore, MIN_TENANT_LABEL_SCORE } = require('../utils/nameSimilarity');

// Same vectors must appear in client/apps/admin/src/utils/name-similarity.test.ts
// The score asks "does this name identify the same product?": the brand/name
// words carry it; sizes, grades and spirit types only adjust it.
const H = ['Hennessy VSOP 70cl', 'Hennessy'];
const cases = [
  ['Henkessy', H, 88],          // misspelling of the brand
  ['Hennessy', H, 100],
  ['Henny', H, 80],             // nickname: shared prefix
  ['Hennesy Special', H, 67],   // typo + a word of the tenant's own
  ['Hennessy XO', H, 77],       // different grade costs a little
  ['HENNÉSSY v.s.o.p', ['Hennessy VSOP'], 100],
  ['Jameson', H, 0],            // another brand is no match at all
  ['Jameson 70cl', H, 0],       // a shared size does not make it a match
  ['Jameson VSOP', H, 0],
  ['VSOP 70cl', H, 0],          // generic words alone name no product
  ['Henkell', H, 0],            // similar-looking but different brand
  ['', H, 0],
];
for (const [name, candidates, expected] of cases) {
  test(`${JSON.stringify(name)} scores ${expected}`, () => assert.strictEqual(nameMatchScore(name, candidates), expected));
}
test('threshold sits between the reference cases', () => {
  assert.ok(nameMatchScore('Henkessy', H) >= MIN_TENANT_LABEL_SCORE);
  assert.ok(nameMatchScore('Jameson', H) < MIN_TENANT_LABEL_SCORE);
});
