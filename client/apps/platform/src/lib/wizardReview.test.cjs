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
const { suggestionGroups, ownListGroups, unitTotals, groupsCost, reviewExtras, unitText, volumeText, SOURCE_GROUP, OTHER_GROUP } = load('wizardReview.ts');
const { initialWizardState, EMPTY_EXTRAS } = load('wizardState.ts');
const { livePlanLines, planningInputKey } = load('wizardLivePlan.ts');
const { wizardNotes } = load('wizardBrief.ts');

const base = { ...initialWizardState, occasion: 'weddings', guests: '200', children: '0', hours: '5', city: 'Abuja', categories: ['beer', 'red-wine', 'water'], items: [] };
const offer = (key, id, name, price, extra = {}) => ({ key, id, name, volumeMl: key === 'beer' ? 330 : key === 'water' ? 750 : 750, price, stock: 999, image: `/img/${id}.png`, ...extra });

test('automatic plan: 1 planned 75cl bottle spread over two 70cl brands shows 2 bottles, like Build', () => {
  const line = { key: 'gin', label: 'Gin', alcoholic: true, bottles: 1 };
  const sample = [offer('gin', 'g1', 'Gin One', 10000, { volumeMl: 700 }), offer('gin', 'g2', 'Gin Two', 9000, { volumeMl: 700 })];
  const [group] = suggestionGroups(base, [line], sample);
  const row = group.products[0];
  assert.deepEqual(row.basis.map(b => b.units), [1, 1]);
  assert.equal(row.quantity, 2);
  assert.equal(row.size, 'Planned 1 bottle of 75cl');
});

test('volumeText / unitText read like the build step', () => {
  assert.equal(volumeText(750), '75cl'); assert.equal(volumeText(1500), '1.5L'); assert.equal(volumeText(333), '333ml');
  assert.equal(unitText(1, 'bottles'), '1 bottle'); assert.equal(unitText(48, 'cans'), '48 cans'); assert.equal(unitText(2, 'cases'), '2 cartons');
});

test('automatic plan: a category without picks is one assumed row priced with the sample brands', () => {
  const lines = livePlanLines(base);
  const sample = [offer('red-wine', 'r1', 'Red One', 10000), offer('red-wine', 'r2', 'Red Two', 8000), offer('beer', 'b1', 'Beer One', 900), offer('water', 'w1', 'Water One', 300)];
  const groups = suggestionGroups(base, lines, sample);
  assert.deepEqual(groups.map(g => g.key), lines.filter(l => l.bottles > 0).map(l => l.key));
  const red = groups.find(g => g.key === 'red-wine');
  assert.equal(red.products.length, 1);
  const row = red.products[0];
  assert.equal(row.status, 'assumed'); assert.equal(row.id, 'auto-red-wine');
  assert.equal(row.quantity, lines.find(l => l.key === 'red-wine').bottles);
  assert.equal(row.quantity, row.basis.reduce((sum, b) => sum + b.units, 0), 'the row shows the bottles the Build step totals');
  assert.match(row.size, row.quantity === lines.find(l => l.key === 'red-wine').bottles ? /\(assumed\)$/ : /^Planned /);
  assert.ok(row.basis.length >= 1 && row.basis.every(b => b.size === '75cl' && b.units > 0), 'basis brands carry their own size (units are in that size, not the assumed one)');
  assert.ok(row.subtotal > 0);
});

test('automatic plan: picked brands are their own rows with image, size, quantity and line cost', () => {
  const state = { ...base, productPicks: { r1: { key: 'red-wine', name: 'Red One', volumeMl: 750, image: '/pick.png' }, r2: { key: 'red-wine', name: 'Red Two', volumeMl: 1500 } }, productQuantities: { r1: 30, r2: 5 } };
  state.productInputsKey = planningInputKey(state);
  const lines = livePlanLines(state);
  const groups = suggestionGroups(state, lines, [offer('red-wine', 'r1', 'Red One', 10000, { image: undefined })], {});
  const red = groups.find(g => g.key === 'red-wine');
  assert.deepEqual(red.products.map(p => [p.id, p.quantity, p.status]), [['auto-product-r1', 30, 'picked'], ['auto-product-r2', 5, 'picked']]);
  assert.equal(red.products[0].image, '/pick.png', 'falls back to the image saved with the pick');
  assert.equal(red.products[0].subtotal, 300000);
  assert.equal(red.products[1].size, '1.5L');
  assert.equal(red.products[1].subtotal, undefined, 'a pick the sample no longer carries is not priced');
  assert.deepEqual(groupsCost(groups.filter(g => g.key === 'red-wine')), { cost: 300000, unpriced: 1 });
});

test('own list: grouped by shop category, unmatched → team sources, outside plan → also on your list', () => {
  const items = [
    { id: 'bottle-1', name: "Gordon's Gin", size: '75cl', unit: 'bottles', quantity: '4', productId: 'p1', slug: 'gordons' },
    { id: 'bottle-2', name: 'Heineken', size: '33cl', unit: 'cans', quantity: '48', productId: 'p2', slug: 'heineken', image: '/h.png' },
    { id: 'bottle-3', name: 'Gulder', size: '', unit: 'cases', quantity: '2' },
    { id: 'bottle-4', name: 'Fudge', size: '200g', unit: 'bottles', quantity: '3', productId: 'p4', slug: 'fudge' },
    { id: 'auto-water', name: 'Water', size: '75cl (assumed)', unit: 'bottles', quantity: '20', fromSuggestions: true },
    { id: 'bottle-5', name: 'Zero', size: '75cl', unit: 'bottles', quantity: '0', productId: 'p5', slug: 'zero' },
  ];
  const candidates = {
    gordons: { category: 'gin', image: '/g.png', sizes: [{ label: '75cl', volumeMl: 750, price: 12000 }] },
    heineken: { category: 'beer', sizes: [{ label: '33cl', volumeMl: 330, price: 800, packSize: 24, packPrice: 700 }] },
    fudge: { sizes: [{ label: '200g', price: 2500 }] },
  };
  const lines = [{ key: 'beer', label: 'Beer & lager', bottles: 300 }, { key: 'water', label: 'Water', bottles: 100 }];
  const groups = ownListGroups(items, candidates, lines);
  assert.deepEqual(groups.map(g => g.key), ['beer', 'gin', 'water', OTHER_GROUP, SOURCE_GROUP]);
  const beer = groups[0];
  assert.equal(beer.planned, 300); assert.equal(beer.label, 'Beer & lager');
  assert.deepEqual(beer.products.map(p => [p.name, p.quantity, p.unit, p.image, p.each, p.subtotal]), [['Heineken', 48, 'cans', '/h.png', 700, 33600]]);
  assert.equal(groups[1].products[0].image, '/g.png'); assert.equal(groups[1].products[0].href, '/product/gordons');
  assert.equal(groups[2].products[0].status, 'assumed');
  assert.equal(groups[3].products[0].name, 'Fudge');
  assert.deepEqual(groups[4].products.map(p => [p.name, p.status, p.subtotal]), [['Gulder', 'source', undefined]]);
  assert.ok(!groups.flatMap(g => g.products).some(p => p.name === 'Zero'), 'zero-quantity lines are dropped');
  assert.deepEqual(unitTotals(groups), [{ unit: 'bottles', quantity: 27 }, { unit: 'cans', quantity: 48 }, { unit: 'cases', quantity: 2 }]);
});

test('own list: a product still loading lands in "Also on your list" until its category is known', () => {
  const items = [{ id: 'b1', name: 'Jameson', size: '75cl', unit: 'bottles', quantity: '2', productId: 'p', slug: 'jameson' }];
  assert.equal(ownListGroups(items, {})[0].key, OTHER_GROUP);
  assert.equal(ownListGroups(items, { jameson: { category: 'whisky', sizes: [] } })[0].key, 'whisky');
});

test('reviewExtras lists every ticked add-on with its quantity and the same ₦ as extrasCost', () => {
  const extraProducts = { glassware: [{ id: 'g', slug: 'g', name: 'Riedel glass', price: 115600, quantity: 2 }], snacks: [] };
  const state = { ...base, extras: { ...EMPTY_EXTRAS, ice: true, cooling: true, staff: true, cocktails: true, glassware: true, snacks: true, delivery: true }, servers: 4, cocktailGuests: 150, extraProducts };
  const lines = livePlanLines(state);
  const extras = reviewExtras(state, lines);
  assert.deepEqual(extras.map(e => e.key), ['ice', 'cooling', 'glassware', 'staff', 'cocktails', 'snacks', 'delivery']);
  const byKey = Object.fromEntries(extras.map(e => [e.key, e]));
  assert.match(byKey.ice.quantity, /^\d+ bags$/); assert.ok(byKey.ice.total > 0);
  assert.equal(byKey.cooling.quantity, '1 cooler'); assert.equal(byKey.cooling.total, 50000);
  assert.equal(byKey.staff.quantity, '4 servers'); assert.equal(byKey.staff.total, 80000); assert.match(byKey.staff.detail, /we suggest 10/);
  assert.equal(byKey.cocktails.quantity, '150 guests'); assert.equal(byKey.cocktails.total, 750000);
  assert.equal(byKey.glassware.quantity, '2 items'); assert.equal(byKey.glassware.total, 231200); assert.equal(byKey.glassware.products.length, 1);
  assert.equal(byKey.snacks.quantity, 'To discuss');
  assert.equal(byKey.delivery.quantity, 'To discuss'); assert.equal(byKey.delivery.total, undefined);
  assert.ok(!('packaging' in byKey), 'unticked add-ons are not listed');
});

test('the request brief stays price-free', () => {
  const state = { ...base, extras: { ...EMPTY_EXTRAS, glassware: true, staff: true }, extraProducts: { glassware: [{ id: 'g', slug: 'g', name: 'Riedel glass', price: 115600, quantity: 2 }] } };
  assert.doesNotMatch(wizardNotes(state), /₦|NGN 1|115/);
});

test('reviewExtras gives each cart-able service its count (units)', () => {
  const state = { ...base, guests: '100', extras: { ...base.extras, staff: true, cocktails: true } };
  const extras = reviewExtras(state, livePlanLines(state));
  const staff = extras.find(e => e.key === 'staff');
  assert.ok(staff.units > 0 && staff.quantity.startsWith(String(staff.units)));
  const cocktails = extras.find(e => e.key === 'cocktails');
  assert.equal(cocktails.units, 100);
});
