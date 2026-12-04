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


const { savingIdeas, applySavings, listCost, productName } = load('occasionSavings.ts');
const { productLineCost } = load('occasionBudgetPlan.ts');
const { rowsPatch } = load('wizardProductPicks.ts');

// Same subcategory by default: swaps are only offered within a subcategory or brand.
const offer = (key, id, price, extra = {}) => ({ key, id, name: `${key} ${id}`, volumeMl: 750, price, stock: 10000, subCategory: `${key}-sub`, ...extra });
const ml = rows => rows.reduce((sum, row) => sum + row.units * row.offer.volumeMl, 0);
const volumeBy = categories => Object.fromEntries(categories.map(c => [c.key, ml(c.rows)]));
const after = (categories, ideas) => {
  const applied = new Map(applySavings(categories, ideas).map(entry => [entry.key, entry.rows]));
  return categories.map(c => ({ ...c, rows: applied.get(c.key) ?? c.rows }));
};

test('cheaper brand covers the same volume; savings shown are the real difference', () => {
  const wine = [offer('red-wine', 'w1', 8000), offer('red-wine', 'w2', 20000), offer('red-wine', 'w3', 45000)];
  const cats = [{ key: 'red-wine', label: 'Red wine', rows: [{ offer: wine[2], units: 10 }], offers: wine }];
  const [idea] = savingIdeas(cats);
  assert.equal(idea.kind, 'brand');
  assert.equal(idea.to.id, 'w1');
  assert.equal(idea.toUnits, 10);
  assert.equal(idea.saving, 10 * 45000 - 10 * 8000);
  assert.equal(listCost(cats) - listCost(after(cats, [idea])), idea.saving);
});

test('same product in a better-value size is a "size" idea and never pours less', () => {
  const small = { ...offer('whisky', 's', 30000), name: 'Jameson Irish Whiskey 75cl' };
  const big = { ...offer('whisky', 'b', 36000), name: 'Jameson Irish Whiskey 1L', volumeMl: 1000 };
  assert.equal(productName(small.name), productName(big.name));
  const cats = [{ key: 'whisky', label: 'Whisky', rows: [{ offer: small, units: 4 }], offers: [small, big] }];
  const [idea] = savingIdeas(cats);
  assert.equal(idea.kind, 'size');
  assert.equal(idea.toUnits, 3, '3 × 1L covers 4 × 75cl');
  assert.ok(idea.toUnits * 1000 >= 4 * 750);
  assert.equal(idea.saving, 4 * 30000 - 3 * 36000);
});

test('merge onto a cheaper brand already chosen removes the dear one', () => {
  const beer = [offer('beer', 'cheap', 500, { volumeMl: 600 }), offer('beer', 'dear', 1200, { volumeMl: 600 })];
  const cats = [{ key: 'beer', label: 'Beer', rows: [{ offer: beer[0], units: 50 }, { offer: beer[1], units: 50 }], offers: beer }];
  const ideas = savingIdeas(cats);
  assert.equal(ideas.length, 1);
  assert.equal(ideas[0].kind, 'merge');
  const [entry] = applySavings(cats, ideas);
  assert.deepEqual(entry.removed, ['dear']);
  assert.deepEqual(entry.rows.map(r => [r.offer.id, r.units]), [['cheap', 100]]);
});

test('case round-up only when it costs no more', () => {
  const cased = offer('beer', 'c', 1000, { packSize: 12, packPrice: 9000 });
  const cats = [{ key: 'beer', label: 'Beer', rows: [{ offer: cased, units: 22 }], offers: [cased] }];
  const [idea] = savingIdeas(cats);
  assert.equal(idea.kind, 'case');
  assert.equal(idea.toUnits, 24);
  assert.equal(idea.saving, productLineCost(cased, 22) - productLineCost(cased, 24));
  assert.equal(savingIdeas([{ ...cats[0], rows: [{ offer: cased, units: 13 }] }]).length, 0, '13 → 24 costs more: no idea');
});

test('many ideas: none touches a bottle twice, all apply together, savings add up, volume never drops', () => {
  const wine = [offer('red-wine', 'w1', 8000), offer('red-wine', 'w2', 12000), offer('red-wine', 'w3', 30000), offer('red-wine', 'w4', 45000)];
  const gin = [offer('gin', 'g1', 15000), offer('gin', 'g2', 40000)];
  const cats = [
    { key: 'red-wine', label: 'Red wine', rows: [{ offer: wine[3], units: 10 }, { offer: wine[2], units: 6 }, { offer: wine[1], units: 5 }], offers: wine },
    { key: 'gin', label: 'Gin', rows: [{ offer: gin[1], units: 4 }], offers: gin },
  ];
  const ideas = savingIdeas(cats);
  const seen = new Set();
  for (const idea of ideas) for (const id of new Set([idea.from.id, idea.to.id])) {
    assert.ok(!seen.has(`${idea.key}:${id}`), `bottle ${id} touched twice`); seen.add(`${idea.key}:${id}`);
  }
  const next = after(cats, ideas);
  const total = ideas.reduce((sum, idea) => sum + idea.saving, 0);
  assert.equal(Math.round((listCost(cats) - listCost(next)) * 100), Math.round(total * 100));
  const before = volumeBy(cats), now = volumeBy(next);
  for (const key of Object.keys(before)) assert.ok(now[key] >= before[key], `${key} volume dropped`);
  for (let i = 1; i < ideas.length; i += 1) assert.ok(ideas[i - 1].saving >= ideas[i].saving, 'biggest saving first');
});

test('stock is respected and unpriced rows are ignored', () => {
  const thin = offer('gin', 'thin', 10000, { stock: 2 });
  const dear = offer('gin', 'dear', 40000);
  assert.equal(savingIdeas([{ key: 'gin', label: 'Gin', rows: [{ offer: dear, units: 4 }], offers: [thin, dear] }]).length, 0);
  const unpriced = { ...dear, id: 'restored', price: 0 };
  assert.equal(savingIdeas([{ key: 'gin', label: 'Gin', rows: [{ offer: unpriced, units: 4 }], offers: [offer('gin', 'g1', 1000), unpriced] }]).length, 0);
});

test('rowsPatch writes every touched category as identities + quantities only', () => {
  const wine = [offer('red-wine', 'w1', 8000), offer('red-wine', 'w4', 45000)];
  const cats = [{ key: 'red-wine', label: 'Red wine', rows: [{ offer: wine[1], units: 10 }], offers: wine }];
  const state = { productQuantities: { w4: 10 }, productPicks: { w4: { key: 'red-wine', name: 'red-wine w4', volumeMl: 750 } } };
  const patch = rowsPatch(state, applySavings(cats, savingIdeas(cats)));
  assert.deepEqual(patch.productQuantities, { w4: 0, w1: 10 });
  assert.ok(!JSON.stringify(patch).includes('price'));
});

test('allSavings runs to a fixed point and reports the exact saving', () => {
  const { allSavings } = load('occasionSavings.ts');
  const wine = [offer('red-wine', 'cheap', 4000), offer('red-wine', 'a', 5700), offer('red-wine', 'b', 6300)];
  const cats = [{ key: 'red-wine', label: 'Red wine', rows: [{ offer: wine[0], units: 20 }, { offer: wine[1], units: 18 }, { offer: wine[2], units: 9 }], offers: wine }];
  assert.equal(savingIdeas(cats).length, 1, 'one round folds only one dear brand onto "cheap"');
  const all = allSavings(cats);
  assert.ok(all.rounds >= 2);
  assert.deepEqual(all.entries[0].rows.map(r => [r.offer.id, r.units]), [['cheap', 47]]);
  assert.deepEqual(all.entries[0].removed.sort(), ['a', 'b']);
  assert.equal(all.saving, 18 * 5700 + 9 * 6300 - 27 * 4000);
  assert.equal(allSavings([{ ...cats[0], rows: [{ offer: wine[0], units: 5 }] }]).entries.length, 0);
});

test('storefront pack rate: the whole line drops to the pack price at the threshold', () => {
  const { packRate, packRateApplied } = load('occasionBudgetPlan.ts');
  const heineken = offer('beer', 'h', 1800, { packUnitPrice: 1700, packThreshold: 12 });
  assert.deepEqual(packRate(heineken), { unitPrice: 1700, threshold: 12 });
  assert.equal(productLineCost(heineken, 11), 11 * 1800, 'below the threshold: normal price');
  assert.equal(productLineCost(heineken, 12), 12 * 1700, 'at the threshold: every bottle at the pack price');
  assert.equal(productLineCost(heineken, 30), 30 * 1700);
  assert.equal(packRateApplied(heineken, 12), true);
  assert.equal(packRateApplied(heineken, 11), false);
  assert.equal(packRate(offer('beer', 'x', 1800, { packUnitPrice: 1800, packThreshold: 12 })), null, 'not cheaper: ignored');
  const both = offer('beer', 'y', 1000, { packSize: 6, packPrice: 5000, packUnitPrice: 950, packThreshold: 6 });
  assert.equal(productLineCost(both, 12), 10000, 'a cheaper case SKU still wins');
  assert.equal(productLineCost(both, 7), Math.min(5000 + 1000, 7 * 950), 'the cheaper of cases + singles and the pack rate');
});

test('rounding up to the pack-rate threshold is a case idea when it costs no more', () => {
  const wine6 = offer('red-wine', 'w', 11200, { packUnitPrice: 10800, packThreshold: 6 });
  const near = savingIdeas([{ key: 'red-wine', label: 'Red wine', rows: [{ offer: wine6, units: 5 }], offers: [wine6] }]);
  assert.equal(near.length, 0, '5 × 11,200 = 56,000 < 6 × 10,800 = 64,800: costs more, no idea');
  const cheap = offer('beer', 'c', 1000, { packUnitPrice: 800, packThreshold: 24 });
  const ideas = savingIdeas([{ key: 'beer', label: 'Beer', rows: [{ offer: cheap, units: 20 }], offers: [cheap] }]);
  assert.equal(ideas.length, 1);
  assert.equal(ideas[0].kind, 'case');
  assert.equal(ideas[0].toUnits, 24, '20 × 1,000 = 20,000 → 24 × 800 = 19,200');
  assert.equal(ideas[0].saving, 800);
});

test('swaps in the same subcategory or brand come first; other cheaper products remain', () => {
  const irish = offer('whisky', 'jameson', 42300, { subCategory: 'irish', brand: 'jameson' });
  const indian = offer('whisky', 'imperial', 5900, { subCategory: 'indian', brand: 'imperial' });
  const tullamore = offer('whisky', 'tullamore', 20000, { subCategory: 'irish', brand: 'tullamore' });
  const jamesonOther = offer('whisky', 'jameson-std', 15000, { subCategory: 'blended', brand: 'jameson' });
  const pick = offers => savingIdeas([{ key: 'whisky', label: 'Whisky', rows: [{ offer: irish, units: 6 }], offers }]).map(idea => [idea.to.id, idea.match]);
  // Only an unrelated cheaper whisky → still offered, marked "other".
  assert.deepEqual(pick([irish, indian]), [['imperial', 'other']]);
  // Same subcategory beats a bigger unrelated saving.
  assert.deepEqual(pick([irish, indian, tullamore]), [['tullamore', 'subcategory']]);
  // Same brand also beats it.
  assert.deepEqual(pick([irish, indian, jamesonOther]), [['jameson-std', 'brand']]);
  // Missing ids never match.
  assert.deepEqual(pick([irish, offer('whisky', 'bare', 1000, { subCategory: undefined })]), [['bare', 'other']]);
});

test('related ideas are listed before unrelated ones across rows', () => {
  const demi = offer('champagne', 'mumm-demi', 102000, { subCategory: 'demi-sec', brand: 'mumm' });
  const roederer = offer('champagne', 'roederer', 73000, { subCategory: 'brut', brand: 'roederer' });
  const red = offer('red-wine', 'claret', 8100, { subCategory: 'dry-red' });
  const redCheap = offer('red-wine', 'dry-cheap', 7000, { subCategory: 'dry-red' });
  const ideas = savingIdeas([
    { key: 'champagne', label: 'Champagne', rows: [{ offer: demi, units: 9 }], offers: [demi, roederer] },
    { key: 'red-wine', label: 'Red wine', rows: [{ offer: red, units: 30 }], offers: [red, redCheap] },
  ]);
  assert.deepEqual(ideas.map(idea => [idea.to.id, idea.match]), [['dry-cheap', 'subcategory'], ['roederer', 'other']]);
});

test('a better-value size of the same product needs no subcategory match', () => {
  const small = { key: 'vodka', id: 'a75', name: 'Smirnoff 75cl', volumeMl: 750, price: 10000, stock: 100 };
  const big = { key: 'vodka', id: 'a1l', name: 'Smirnoff 1L', volumeMl: 1000, price: 11000, stock: 100 };
  const ideas = savingIdeas([{ key: 'vodka', label: 'Vodka', rows: [{ offer: small, units: 4 }], offers: [small, big] }]);
  assert.deepEqual(ideas.map(idea => idea.kind), ['size']);
});
