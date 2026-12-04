const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module');
const ts = require('typescript');

function load(name) {
  const file = path.resolve(__dirname, '../lib', name);
  const m = new Module(file, module); m.paths = module.paths;
  m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, target: ts.ScriptTarget.ES2019 },
  }).outputText, file);
  return m.exports;
}

const { addBottle, validateBottleList, publicBottleChoices, preferredBottleSize, MAX_BOTTLE_ITEMS } = load('weddingBottleList.ts');
const item = (over = {}) => ({ id: 'x1', name: 'Wine', productId: 'p1', slug: 'wine', size: '', unit: 'bottles', quantity: '1', ...over });

test('preferred bottle size picks 75cl over 1L and ignores mini formats', () => {
  const sizes = [
    { label: '18.75cl', price: 2000 },
    { label: '1L', price: 12000 },
    { label: '75cl', price: 8000 },
  ];
  assert.equal(preferredBottleSize(sizes)?.label, '75cl');
  assert.equal(preferredBottleSize([{ label: '1L', price: 12000 }, { label: '18.75cl', price: 2000 }])?.label, '1L');
  assert.equal(preferredBottleSize([{ label: '18.75cl', price: 2000 }])?.label, '18.75cl');
  assert.equal(preferredBottleSize([]), undefined);
});

test('publicBottleChoices extracts size options with prices from the card payload', () => {
  const payload = { success: true, data: { products: [{
    _id: 'p1', name: 'Chateau Vartely Muscat', slug: 'chateau-vartely-muscat',
    primaryImage: 'https://img.example/a.jpg',
    sizes: [
      { displayName: '75cl', volumeMl: 750, pricing: { websitePrice: 8000 } },
      { displayName: '1L', volumeMl: 1000, pricing: { websitePrice: 12000 } },
    ],
  }] } };
  const [choice] = publicBottleChoices(payload);
  assert.equal(choice.productId, 'p1');
  assert.deepEqual(choice.sizes, [
    { label: '75cl', price: 8000 },
    { label: '1L', price: 12000 },
  ]);
});

test('publicBottleChoices falls back to vendor sizes and drops invalid entries', () => {
  const payload = { success: true, data: { products: [{
    _id: 'p2', name: 'Beer', slug: 'beer',
    availableAt: [{ sizes: [{ size: '330ml Can (6 Pack)', pricing: { websitePrice: 4500 } }, { size: 'Broken', pricing: { websitePrice: 0 } }] }],
  }] } };
  const [choice] = publicBottleChoices(payload);
  assert.deepEqual(choice.sizes, [{ label: '330ml Can (6 Pack)', price: 4500 }, { label: 'Broken' }]);
});

test('addBottle pre-fills the chosen size and dedupes per product+size', () => {
  const sizes = [{ label: '75cl', price: 8000 }, { label: '1L', price: 12000 }];
  const first = addBottle([], { name: 'Wine', productId: 'p1', slug: 'wine', size: '75cl', sizes });
  assert.equal(first.items.length, 1);
  assert.equal(first.items[0].size, '75cl');
  const again = addBottle(first.items, { name: 'Wine', productId: 'p1', slug: 'wine', size: '75cl', sizes });
  assert.equal(again.items.length, 1, 'same product+size increments quantity');
  assert.equal(again.items[0].quantity, '2');
  const otherSize = addBottle(again.items, { name: 'Wine', productId: 'p1', slug: 'wine', size: '1L', sizes });
  assert.equal(otherSize.items.length, 2, 'a different size is its own row');
  assert.equal(otherSize.items[1].size, '1L');
});

test('bottle list allows up to 20 entries — what one request holds', () => {
  assert.equal(MAX_BOTTLE_ITEMS, 20);
  const items = Array.from({ length: 20 }, (_, i) => item({ id: `bottle-${i + 1}`, name: `Bottle ${i + 1}`, productId: `p${i}` }));
  assert.equal(validateBottleList(items), undefined, '20 entries are valid');
  assert.match(validateBottleList([...items, item({ id: 'bottle-21', name: 'Bottle 21', productId: 'p21' })]), /20/);
  const full = addBottle(items, { name: 'Bottle 21', productId: 'p21' });
  assert.match(full.error, /20/);
  const more = addBottle(items, { name: 'Bottle 1', productId: 'p0' });
  assert.equal(more.error, undefined, 'adding to an existing row still works on a full list');
});
