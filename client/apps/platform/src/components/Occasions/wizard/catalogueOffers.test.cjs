const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module');
const ts = require('typescript');
const sourceRoot = path.resolve(__dirname, '../../..');
function load(relative) {
  const m = new Module(relative, module); m.paths = module.paths;
  m.require = request => {
    if (request.startsWith('@/') || request.startsWith('./') || request.startsWith('../')) {
      const base = request.startsWith('@/') ? path.resolve(sourceRoot, request.slice(2)) : path.resolve(path.dirname(path.join(sourceRoot, relative)), request);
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
const { planningOffersFromProducts, dedupeOffers, catalogueSearchUrl } = load('components/Occasions/wizard/useCatalogueOffers.ts');
const size = (id, label, price, extra = {}) => ({ _id: id, size: label, stock: 100, pricing: { websitePrice: price, currency: 'NGN' }, ...extra });
const product = (name, sizes, extra = {}) => ({ id: name, slug: name, name, abv: 40, isAlcoholic: true,
  availableAt: [{ _id: 'l1', tenant: { _id: 't', name: 'Seller', slug: 's' }, sizes }], ...extra });

test('pack attaches only when it holds the same bottle size and saves money', () => {
  const [gin] = planningOffersFromProducts([product('Gin', [size('s1', '75cl', 10000), size('s2', 'Case of 24 - 33cl', 50000), size('s3', '6 x 75cl', 54000)])], 'gin');
  assert.equal(gin.volumeMl, 750);
  assert.equal(gin.packSize, 6, 'the 24×33cl case is ignored for a 75cl bottle');
  assert.equal(gin.packPrice, 54000);
});

test('alcoholic minis under 50cl are not event stock; non-alcoholic cans stay', () => {
  assert.equal(planningOffersFromProducts([product('Mini', [size('s1', '20cl', 3000)])], 'gin').length, 0);
  const juice = planningOffersFromProducts([product('Juice', [size('s1', '33cl', 400)], { abv: 0, isAlcoholic: false })], 'juice');
  assert.equal(juice.length, 1);
});

test('dedupe keeps one row per product PER CATEGORY', () => {
  const a = { key: 'champagne', id: '1', name: 'Fizz', volumeMl: 750, price: 9000, stock: 5 };
  const b = { ...a, key: 'sparkling-wine', id: '2', price: 8000 };
  const c = { ...a, id: '3', price: 8500 };
  const out = dedupeOffers([a, b, c]);
  assert.equal(out.length, 2, 'the product stays in both categories');
  assert.equal(out.find(o => o.key === 'champagne').price, 8500, 'cheapest listing within the category');
});

test('every single-bottle size rides on the offer so the customer can switch', () => {
  const [ciroc] = planningOffersFromProducts([product('Ciroc', [
    size('s1', '1L', 42000), size('s2', '70cl', 31000), size('s3', '20cl', 9000), size('s4', '6 x 1L', 241800), size('s5', '6 x 70cl', 180000),
  ])], 'vodka');
  assert.equal(ciroc.volumeMl, 1000, 'the 1L stays the default (no 75cl)');
  assert.deepEqual(ciroc.sizes.map(entry => [entry.volumeMl, entry.price]), [[700, 31000], [1000, 42000]], 'smallest first; the 20cl mini and packs are not sizes');
  assert.equal(ciroc.sizes.find(entry => entry.volumeMl === 1000).id, ciroc.id, 'the default is one of its sizes');
  assert.equal(ciroc.sizes.find(entry => entry.volumeMl === 700).packSize, 6, 'each size keeps its own case');
  assert.ok(ciroc.sizes.every(entry => entry.sizes === undefined), 'no nesting');
  const [single] = planningOffersFromProducts([product('Gin', [size('s1', '75cl', 10000)])], 'gin');
  assert.equal(single.sizes, undefined, 'one size → nothing to choose');
});

test('sizes labelled with a note in brackets still count ("150cl (Magnum)", "70cl (Standard)")', () => {
  const [veuve] = planningOffersFromProducts([product('Veuve', [
    size('s1', '150cl (Magnum)', 238100, { volumeMl: 0 }), size('s2', '70cl', 105700, { volumeMl: 0 }),
  ])], 'champagne');
  assert.deepEqual(veuve.sizes.map(entry => [entry.volumeMl, entry.price]), [[700, 105700], [1500, 238100]]);
  const [tequila] = planningOffersFromProducts([product('Tequila', [size('s1', '1.75 Liter', 90000), size('s2', '70cl (Standard)', 40000)])], 'tequila');
  assert.deepEqual(tequila.sizes.map(entry => entry.volumeMl), [700, 1750]);
  const packs = planningOffersFromProducts([product('Gin', [size('s1', '75cl (6 Pack)', 54000), size('s2', '75cl', 10000)])], 'gin');
  assert.equal(packs[0].sizes, undefined, 'a pack in brackets is never a bottle size');
  const [extra] = planningOffersFromProducts([product('Rum', [size('s1', '1L (Extra)', 30000), size('s2', '75cl', 20000)])], 'rum');
  assert.deepEqual(extra.sizes.map(entry => entry.volumeMl), [750, 1000], 'a word note with an x is still a note');
});

test('ready-to-drink cocktails: the shop category slug, and single-serve sizes count', () => {
  // The planner's key is "cocktails"; the catalogue category is "ready-to-drink-cocktails".
  assert.match(catalogueSearchUrl('http://api', 'cocktails'), /[?&]category=ready-to-drink-cocktails(&|$)/);
  assert.match(catalogueSearchUrl('http://api', 'red-wine'), /[?&]category=red-wine(&|$)/, 'other keys are the slug');
  const [ice] = planningOffersFromProducts([product('Smirnoff Ice', [size('s1', 'Bottle 330ml', 1200), size('s2', 'Bottle 600ml', 2200), size('s3', 'Can 330ml', 1300)], { abv: 5 })], 'cocktails');
  assert.ok(ice, 'a 33cl RTD is party stock');
  assert.deepEqual(ice.sizes.map(entry => entry.volumeMl), [330, 600]);
  const [mojito] = planningOffersFromProducts([product('MG Mojito', [size('s1', 'Bottle 275ml', 2500)], { abv: 15 })], 'cocktails');
  assert.equal(mojito.volumeMl, 275);
  assert.equal(planningOffersFromProducts([product('Mini Gin', [size('s1', '33cl', 3000)])], 'gin').length, 0, 'spirit minis stay out');
});

test('beer and cider are single-serve: cans and 33cl bottles are party stock', () => {
  const [bud] = planningOffersFromProducts([product('Budweiser', [size('s1', 'Can 440ml', 900)], { abv: 5 })], 'beer');
  assert.equal(bud.volumeMl, 440, 'a can-only beer is no longer dropped');
  const [heineken] = planningOffersFromProducts([product('Heineken', [size('s1', 'Bottle 450ml', 800), size('s2', 'Bottle 600ml', 1000), size('s3', 'Can 330ml', 700)], { abv: 5 })], 'beer');
  assert.deepEqual(heineken.sizes.map(entry => entry.volumeMl), [330, 450, 600]);
  assert.equal(planningOffersFromProducts([product('Cider', [size('s1', 'Can 330ml', 900)], { abv: 4.5 })], 'cider').length, 1);
});

test('each size carries its listing display name for the pills', () => {
  const [guinness] = planningOffersFromProducts([product('Guinness', [size('s1', 'Bottle 600ml', 1700), size('s2', 'Can 440ml', 1600)], { abv: 7.5 })], 'beer');
  assert.deepEqual(guinness.sizes.map(entry => entry.sizeLabel), ['Can 440ml', 'Bottle 600ml']);
  const [veuve] = planningOffersFromProducts([product('Veuve', [size('s1', '150cl', 238100, { displayName: '150cl (Magnum)' }), size('s2', '70cl', 105700, { displayName: '70cl (Standard)' })])], 'champagne');
  assert.deepEqual(veuve.sizes.map(entry => entry.sizeLabel), ['70cl (Standard)', '150cl (Magnum)'], 'displayName wins over size');
  assert.equal(veuve.sizeLabel, '70cl (Standard)');
});

test('search cards carry their planner category', () => {
  const { listCandidateFromProduct } = load('components/Occasions/wizard/usePastedListMatches.ts');
  const card = { _id: 'p1', slug: 'jack', name: 'Jack Daniels', abv: 40, isAlcoholic: true, category: { name: 'Bourbon', slug: 'bourbon', type: 'bourbon' },
    availableAt: [{ _id: 'l1', tenant: { _id: 't', name: 'S', slug: 's' }, sizes: [{ _id: 's1', size: '75cl', stock: 10, pricing: { websitePrice: 20000, currency: 'NGN' } }] }] };
  assert.equal(listCandidateFromProduct(card).category, 'whisky');
});
