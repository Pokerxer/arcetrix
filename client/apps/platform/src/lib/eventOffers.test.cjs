const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module');
const ts = require('typescript');
const sourceRoot = path.resolve(__dirname, '..');

function load(relative, mocks = {}) {
  const filename = path.join(sourceRoot, relative);
  const cache = new Map();
  function read(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const m = new Module(file, module); m.paths = module.paths; cache.set(file, m);
    m.require = request => {
      if (request in mocks) return mocks[request];
      if (request.startsWith('@/')) {
        const alias = path.resolve(sourceRoot, request.slice(2));
        const found = [alias, `${alias}.ts`, `${alias}.tsx`, path.join(alias, 'index.ts')].find(file => fs.existsSync(file) && fs.statSync(file).isFile());
        return read(found || alias);
      }
      if (request.startsWith('./') || request.startsWith('../')) {
        const fromFile = path.resolve(path.dirname(file), request);
        const fromRoot = path.resolve(sourceRoot, request);
        const candidates = [fromFile, `${fromFile}.ts`, `${fromFile}.tsx`, path.join(fromFile, 'index.ts'), fromRoot, `${fromRoot}.ts`, `${fromRoot}.tsx`];
        const found = candidates.find(file => fs.existsSync(file) && fs.statSync(file).isFile());
        return read(found || fromFile);
      }
      return require(request);
    };
    m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'),
      { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, target: ts.ScriptTarget.ES2022 } }).outputText, file);
    return m.exports;
  }
  return read(filename);
}

const { allocateRequirement, linesSubtotal, budgetTracker, eventGroup } = load('lib/eventOffers.ts');

test('allocation distributes the requirement across offers, sum preserved, floor respected', () => {
  const offers = [
    { offerKey: 'a', productId: 'a', slug: 'a', name: 'A Water', size: '75cl', price: 300 },
    { offerKey: 'b', productId: 'b', slug: 'b', name: 'B Water', size: '75cl', price: 350 },
    { offerKey: 'c', productId: 'c', slug: 'c', name: 'C Water', size: '75cl', price: 400 },
  ];
  const lines = allocateRequirement(600, offers);
  assert.deepEqual(lines.map(line => line.quantity), [200, 200, 200]);
  assert.equal(lines.reduce((sum, line) => sum + line.quantity, 0), 600);
  // remainder goes to the first offers
  const uneven = allocateRequirement(7, offers);
  assert.deepEqual(uneven.map(line => line.quantity), [3, 2, 2]);
  assert.equal(uneven.reduce((sum, line) => sum + line.quantity, 0), 7);
  // no requirement or no offers → nothing
  assert.deepEqual(allocateRequirement(0, offers), []);
  assert.deepEqual(allocateRequirement(50, []), []);
});

test('line totals and subtotals price the plan from live offers', () => {
  const offers = [
    { offerKey: 'a', productId: 'a', slug: 'a', name: 'A', size: '75cl', price: 300 },
    { offerKey: 'b', productId: 'b', slug: 'b', name: 'B', size: '75cl', price: 350 },
  ];
  const lines = allocateRequirement(10, offers).map(line => ({ ...line, key: 'water', label: 'Water' }));
  assert.equal(linesSubtotal(lines), 5 * 300 + 5 * 350);
  // unpriced spec lines contribute nothing to the subtotal
  assert.equal(linesSubtotal([{ key: 'rum', label: 'Rum', quantity: 4 }]), 0);
});

test('budget tracker flags over- and on-track plans', () => {
  assert.deepEqual(budgetTracker('', 1000), { budget: null, remaining: null, status: 'none' });
  assert.deepEqual(budgetTracker('500000', 400000), { budget: 500000, remaining: 100000, status: 'on-track' });
  assert.deepEqual(budgetTracker('500000', 650000), { budget: 500000, remaining: -150000, status: 'over' });
  assert.equal(budgetTracker('abc', 0).status, 'none');
});

test('every fine category maps to an event group for the deterministic math', () => {
  const { FINE_CATEGORIES } = load('lib/occasionCategories.ts');
  for (const category of FINE_CATEGORIES) {
    assert.ok(['toast', 'wine', 'beer', 'spirits', 'alcohol-free'].includes(eventGroup(category.id)), category.id);
  }
});
