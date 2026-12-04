// ?flavor= on the public product search. The shop's taste chips send flavour
// NAMES (`?flavor=smoky,peaty`). On the live catalogue (2026-12-01) no product
// had `flavors` refs, while 848 of 1,058 approved products had a
// `flavorProfile` — so a name must also match `flavorProfile`, or every chip
// answers zero products.
const test = require('node:test');
const assert = require('node:assert/strict');

const { buildFlavorFilterClause } = require('../services/product.service');

test('flavour names also match the flavorProfile list, lower-cased and de-duplicated', () => {
  assert.deepEqual(
    buildFlavorFilterClause({ flavorIds: ['f1'], names: ['Smoky', ' peaty ', 'smoky'] }),
    { $or: [{ flavors: { $in: ['f1'] } }, { flavorProfile: { $in: ['smoky', 'peaty'] } }] },
  );
});

test('ids alone only match the flavors refs', () => {
  assert.deepEqual(buildFlavorFilterClause({ flavorIds: ['f1'], names: [] }), { flavors: { $in: ['f1'] } });
});

test('an unknown name with no refs still matches only by profile — never everything', () => {
  const clause = buildFlavorFilterClause({ flavorIds: [], names: ['nonsense'] });
  assert.deepEqual(clause, { $or: [{ flavors: { $in: [] } }, { flavorProfile: { $in: ['nonsense'] } }] });
});
