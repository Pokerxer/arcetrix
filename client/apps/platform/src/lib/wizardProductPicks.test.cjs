const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module');
const ts = require('typescript');
const sourceRoot = __dirname;

function load(relative, mocks = {}) {
  const m = new Module(relative, module); m.paths = module.paths;
  m.require = request => {
    if (request in mocks) return mocks[request];
    if (request.startsWith('@/')) {
      const alias = path.resolve(sourceRoot, '..', request.slice(2));
      const found = [alias, `${alias}.ts`, `${alias}.tsx`, path.join(alias, 'index.ts')].find(file => fs.existsSync(file) && fs.statSync(file).isFile());
      return load(path.relative(sourceRoot, found || alias).split(path.sep).join('/'));
    }
    if (request.startsWith('./') || request.startsWith('../')) {
      const base = request.startsWith('../') ? path.resolve(sourceRoot, request) : path.resolve(path.dirname(path.join(sourceRoot, relative)), request);
      const found = [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts')].find(file => fs.existsSync(file) && fs.statSync(file).isFile());
      return load(path.relative(sourceRoot, found || base).split(path.sep).join('/'));
    }
    return require(request);
  };
  m._compile(ts.transpileModule(fs.readFileSync(path.join(sourceRoot, relative), 'utf8'),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText,
    path.join(sourceRoot, relative));
  return m.exports;
}

const { categoryPlan, alcoholServingsPerDrinker, servingSize } = load('occasionQuantityPlan.ts');

const { chosenRows, quantityPatch, sizePatch, togglePatch, resetPatch, planEstimate } = load('wizardProductPicks.ts');
const { liveWizardState, livePlanLines, planningInputKey } = load('wizardLivePlan.ts');
const { initialWizardState } = load('wizardState.ts');

const offer = (id, extra = {}) => ({ key: 'red-wine', id, name: `Wine ${id}`, volumeMl: 750, price: 5000, stock: 1000, ...extra });
// 6 default brands (a–f) + one more to add (g).
const sample = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(id => offer(id));
const extra = sample[6];
const base = { ...initialWizardState, occasion: 'weddings', guests: '100', children: '0', hours: '4', categories: ['red-wine'], items: [], buildMode: 'suggestions' };
// mirror the wizard shell: productQuantities patches stamp the input signature
const apply = (state, patch) => ({ ...state, ...patch, ...(patch.productQuantities ? { productInputsKey: planningInputKey(state) } : {}) });
const wine = state => livePlanLines(state).find(line => line.key === 'red-wine');

test('stepping one brand keeps every other brand — the category never collapses', () => {
  const line = wine(base);
  const rows = chosenRows(base, line, sample);
  assert.equal(rows.length, 6, 'six default brands');
  assert.equal(rows.reduce((s, r) => s + r.units, 0), line.bottles, 'defaults cover the plan');
  const before = rows.map(r => r.units);
  const next = apply(base, quantityPatch(base, line, rows, 'b', before[1] + 1));
  const after = chosenRows(next, wine(next), sample).map(r => [r.offer.id, r.units]);
  assert.deepEqual(after, rows.map((row, index) => [row.offer.id, before[index] + (row.offer.id === 'b' ? 1 : 0)]), 'only the stepped brand moved');
  assert.equal(wine(next).bottles, line.bottles + 1, 'category total = previous + 1');
  const items = liveWizardState(next).items.filter(i => i.id.startsWith('auto-product-'));
  assert.equal(items.length, 6, 'all six brands travel to the request');
  assert.ok(!JSON.stringify(items).includes('5000'), 'no prices in the request rows');
});

test('adding / removing a brand re-spreads the same volume; last brand stays', () => {
  const line = wine(base);
  const rows = chosenRows(base, line, sample);
  const added = apply(base, togglePatch(base, line, rows, extra));
  const addedRows = chosenRows(added, wine(added), sample);
  assert.equal(addedRows.length, 7);
  assert.equal(addedRows.reduce((s, r) => s + r.units, 0), line.bottles, 'same 750ml volume, same bottle count');
  const removed = apply(added, togglePatch(added, wine(added), addedRows, sample[0]));
  const removedRows = chosenRows(removed, wine(removed), sample);
  assert.deepEqual(removedRows.map(r => r.offer.id), ['b', 'c', 'd', 'e', 'f', 'g']);
  assert.equal(removedRows.reduce((s, r) => s + r.units, 0), line.bottles);
  let single = removed;
  for (const id of ['b', 'c', 'd', 'e', 'f']) single = apply(single, togglePatch(single, wine(single), chosenRows(single, wine(single), sample), sample.find(o => o.id === id)));
  const last = chosenRows(single, wine(single), sample);
  assert.equal(last.length, 1);
  assert.equal(togglePatch(single, wine(single), last, last[0].offer), null, 'the last brand cannot be removed');
  const reset = apply(single, resetPatch(single, 'red-wine'));
  assert.equal(wine(reset).bottles, line.bottles, 'reset returns to the recommendation');
  assert.equal(chosenRows(reset, wine(reset), sample).length, 6);
});

test('a hand-set quantity is kept when another brand is added or removed', () => {
  const line = wine(base);
  const rows = chosenRows(base, line, sample);
  const edited = apply(base, quantityPatch(base, line, rows, 'a', 40));
  const editedRows = chosenRows(edited, wine(edited), sample);
  const total = editedRows.reduce((s, r) => s + r.units, 0);
  const added = apply(edited, togglePatch(edited, wine(edited), editedRows, extra));
  const addedRows = chosenRows(added, wine(added), sample);
  assert.deepEqual(addedRows.map(r => r.offer.id), ['a', 'b', 'c', 'd', 'e', 'f', 'g']);
  assert.equal(addedRows.find(r => r.offer.id === 'a').units, 40, 'the edited brand keeps its typed quantity');
  assert.ok(addedRows.find(r => r.offer.id === 'g').units > 0, 'the new brand gets bottles');
  assert.equal(addedRows.reduce((s, r) => s + r.units, 0), total, 'the rest of the volume is re-spread over the other brands');
  const removed = apply(added, togglePatch(added, wine(added), addedRows, sample[1]));
  const removedRows = chosenRows(removed, wine(removed), sample);
  assert.equal(removedRows.find(r => r.offer.id === 'a').units, 40, 'still kept after removing another brand');
  assert.equal(removedRows.reduce((s, r) => s + r.units, 0), total);
  assert.ok(!JSON.stringify(liveWizardState(removed).items).includes('edited'), 'the flag never travels in the request');
});

test('when every brand is hand-set, a new brand starts at one bottle and nothing else moves', () => {
  let state = base;
  for (const [id, units] of [['a', 30], ['b', 20], ['c', 10], ['d', 5], ['e', 5], ['f', 5]]) state = apply(state, quantityPatch(state, wine(state), chosenRows(state, wine(state), sample), id, units));
  const rows = chosenRows(state, wine(state), sample);
  const added = apply(state, togglePatch(state, wine(state), rows, extra));
  assert.deepEqual(chosenRows(added, wine(added), sample).map(r => [r.offer.id, r.units]), [['a', 30], ['b', 20], ['c', 10], ['d', 5], ['e', 5], ['f', 5], ['g', 1]]);
  const removed = apply(added, togglePatch(added, wine(added), chosenRows(added, wine(added), sample), sample[2]));
  assert.deepEqual(chosenRows(removed, wine(removed), sample).map(r => [r.offer.id, r.units]), [['a', 30], ['b', 20], ['d', 5], ['e', 5], ['f', 5], ['g', 11]], 'the only unedited brand takes the removed volume');
});

test('a category starts with up to six brands; a small one lists only brands that get bottles', () => {
  const line = wine(base);
  assert.equal(chosenRows(base, line, sample).length, 6);
  const small = chosenRows(base, { ...line, bottles: 4 }, sample);
  assert.deepEqual(small.map(r => [r.offer.id, r.units]), [['a', 2], ['b', 1], ['c', 1]], 'no 0-bottle rows');
});

test('reset forgets hand-set quantities', () => {
  const line = wine(base);
  const edited = apply(base, quantityPatch(base, line, chosenRows(base, line, sample), 'a', 40));
  const reset = apply(edited, resetPatch(edited, 'red-wine'));
  const rows = chosenRows(reset, wine(reset), sample);
  const added = apply(reset, togglePatch(reset, wine(reset), rows, extra));
  const addedRows = chosenRows(added, wine(added), sample);
  assert.equal(addedRows.reduce((s, r) => s + r.units, 0), line.bottles, 'a plain re-spread again');
  assert.notEqual(addedRows.find(r => r.offer.id === 'a').units, 40);
});

test('a bigger bottle covers the plan with fewer bottles; estimate prices cases and per guest', () => {
  const line = wine(base);
  const magnum = offer('m', { volumeMl: 1500, price: 9000, packSize: 6, packPrice: 48000 });
  const rows = chosenRows(base, line, sample);
  const next = apply(base, togglePatch(base, line, rows, magnum));
  const mixed = chosenRows(next, wine(next), [...sample, magnum]);
  const ml = mixed.reduce((s, r) => s + r.units * r.offer.volumeMl, 0);
  assert.ok(ml >= line.bottles * 750 && ml < line.bottles * 750 + 1500, `volume covered once (${ml}ml)`);
  assert.ok(mixed.reduce((s, r) => s + r.units, 0) < line.bottles, 'magnums mean fewer bottles');
  const est = planEstimate(base, livePlanLines(base), [...sample, { ...offer('w', { key: 'water', volumeMl: 500, price: 200 }) }]);
  assert.ok(est.cost > 0);
  assert.equal(est.savings, 0, 'no packs in the default wine sample');
});

test('sizePatch swaps a brand to another size and keeps the drink volume covered', () => {
  const line = wine(base);
  const rows = chosenRows(base, line, sample);
  const a = rows.find(row => row.offer.id === 'a');
  const magnum = offer('a-1500', { name: 'Wine a', volumeMl: 1500, price: 9500 });
  const next = apply(base, sizePatch(base, line, rows, 'a', magnum));
  const after = chosenRows(next, wine(next), sample, { [magnum.id]: magnum });
  assert.ok(!after.some(row => row.offer.id === 'a'), 'the old size is gone');
  const swapped = after.find(row => row.offer.id === 'a-1500');
  assert.equal(swapped.units, Math.ceil(a.units * 750 / 1500), 'same volume in the new size, rounded up');
  assert.equal(after.length, rows.length, 'other brands stay');
  assert.equal(next.productQuantities.a, 0);
  assert.ok(next.productPicks['a-1500'].edited, 'a chosen size is hand-set');
  assert.equal(after.findIndex(row => row.offer.id === 'a-1500'), rows.findIndex(row => row.offer.id === 'a'), 'keeps its place');
  const one = apply(base, sizePatch(base, line, rows.map(row => row.offer.id === 'a' ? { ...row, units: 1 } : row), 'a', magnum));
  assert.equal(one.productQuantities['a-1500'], 1, 'never rounds down to zero');
});
