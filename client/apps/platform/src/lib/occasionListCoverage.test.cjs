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


const { plannerKeyForCategory, listCoverage, listBudget, listEntry } = load('occasionListCoverage.ts');

test('shop categories map onto planner rows (whisky family → Whisky)', () => {
  assert.equal(plannerKeyForCategory({ slug: 'bourbon', type: 'bourbon' }), 'whisky');
  assert.equal(plannerKeyForCategory({ slug: 'irish-whiskey' }), 'whisky');
  assert.equal(plannerKeyForCategory({ slug: 'port-wine' }), 'fortified-wine');
  assert.equal(plannerKeyForCategory({ slug: 'soda' }), 'soft-drinks');
  assert.equal(plannerKeyForCategory({ slug: 'gift-sets-hampers', type: 'gift_set' }), undefined, 'gift sets are no planner row');
  assert.equal(plannerKeyForCategory(undefined), undefined);
});

test('list bottles count against their category; volume, not bottle count, decides what is left', () => {
  const lines = [{ key: 'whisky', label: 'Whisky', bottles: 5 }, { key: 'beer', label: 'Beer', bottles: 10 }, { key: 'water', label: 'Water', bottles: 4 }];
  const unitMl = key => key === 'beer' ? 330 : key === 'water' ? 500 : 750;
  const entries = [
    { key: 'whisky', name: 'Jack', units: 3, volumeMl: 750 },
    { key: 'whisky', name: 'Jameson', units: 1, volumeMl: 700 },
    { key: 'beer', name: 'Star 60cl', units: 6, volumeMl: 600 },
    { key: 'water', name: 'Water', units: 10, volumeMl: 500 },
    { key: 'gin', name: 'Gordons', units: 2, volumeMl: 750 },
    { name: 'Gulder (not found)', units: 4 },
  ];
  const { lines: out, others } = listCoverage(lines, unitMl, entries);
  assert.deepEqual(out.find(l => l.key === 'whisky'), { key: 'whisky', label: 'Whisky', planned: 5, onList: 4, left: 2, extra: 0 }, '3×75cl + 70cl = 2,950ml of 3,750ml → 2 left (rounded up)');
  assert.equal(out.find(l => l.key === 'beer').left, 0, '6 × 60cl = 3,600ml covers 10 × 33cl');
  assert.deepEqual(out.find(l => l.key === 'water'), { key: 'water', label: 'Water', planned: 4, onList: 10, left: 0, extra: 6 });
  assert.deepEqual(others.map(e => e.name), ['Gordons', 'Gulder (not found)'], 'unplanned or unknown lines are listed apart');
});

test('budget left = cap − priced list cost; unpriced lines are counted', () => {
  const entries = [{ name: 'a', units: 3, unitPrice: 1000 }, { name: 'b', units: 2 }];
  assert.deepEqual(listBudget(entries, 10000), { cost: 3000, unpriced: 1, cap: 10000, left: 7000 });
  assert.equal(listBudget([{ name: 'a', units: 12, unitPrice: 1000 }], 10000).left, -2000, 'over budget is negative');
  assert.deepEqual(listBudget(entries, undefined), { cost: 3000, unpriced: 1 }, 'no budget, no "left"');
});

test('a list row becomes an entry: size by label, pack price from the pack size, cartons uncounted', () => {
  const candidate = { category: 'whisky', sizes: [{ label: '75cl', volumeMl: 750, price: 10000, packSize: 6, packPrice: 9000 }] };
  assert.deepEqual(listEntry('Jack', candidate, '75CL', 3, 'bottles'), { name: 'Jack', units: 3, key: 'whisky', volumeMl: 750, unitPrice: 10000 });
  assert.equal(listEntry('Jack', candidate, '75cl', 6, 'bottles').unitPrice, 9000, 'pack rate from 6');
  assert.deepEqual(listEntry('Jack', candidate, '75cl', 2, 'cases'), { name: 'Jack', units: 2, key: 'whisky' }, 'pack size to confirm → no volume, no price');
  assert.deepEqual(listEntry('Gulder', null, '', 4, 'bottles'), { name: 'Gulder', units: 4 });
});

