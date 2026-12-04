const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module');
const ts = require('typescript');
const sourceRoot = __dirname;

function load(relative) {
  const m = new Module(relative, module); m.paths = module.paths;
  m.require = request => {
    if (request.startsWith('./')) {
      const base = path.resolve(path.dirname(path.join(sourceRoot, relative)), request);
      const found = [base, `${base}.ts`].find(file => fs.existsSync(file) && fs.statSync(file).isFile());
      return load(path.relative(sourceRoot, found || base));
    }
    return require(request);
  };
  m._compile(ts.transpileModule(fs.readFileSync(path.join(sourceRoot, relative), 'utf8'),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, target: ts.ScriptTarget.ES2022 } }).outputText,
    path.join(sourceRoot, relative));
  return m.exports;
}

const {
  parseListLine, parseList, matchScore, rankCandidates, closestCandidates, searchQueries, chooseSize, listLineToItem, mergeListItems, MAX_LIST_LINES,
  packInfoFromProduct, withPackInfo, unitPriceFor,
} = load('occasionListParse.ts');
const pick = line => line && { name: line.name, quantity: line.quantity, unit: line.unit, ...(line.sizeMl ? { sizeMl: line.sizeMl } : {}), ...(line.packSize ? { packSize: line.packSize } : {}) };

test('WhatsApp-style lines → name, quantity, unit', () => {
  assert.deepEqual(pick(parseListLine('Hennessy VS x 6')), { name: 'Hennessy VS', quantity: 6, unit: null });
  assert.deepEqual(pick(parseListLine('2 cartons Heineken')), { name: 'Heineken', quantity: 2, unit: 'carton' });
  assert.deepEqual(pick(parseListLine('Moet 12 bottles')), { name: 'Moet', quantity: 12, unit: 'bottle' });
  assert.deepEqual(pick(parseListLine('Coke 50')), { name: 'Coke', quantity: 50, unit: null });
  assert.deepEqual(pick(parseListLine('water 10 packs')), { name: 'water', quantity: 10, unit: 'pack' });
  assert.deepEqual(pick(parseListLine('6x Hennessy')), { name: 'Hennessy', quantity: 6, unit: null });
  assert.deepEqual(pick(parseListLine('12 Moet')), { name: 'Moet', quantity: 12, unit: null });
  assert.deepEqual(pick(parseListLine('Malt - 3 crates')), { name: 'Malt', quantity: 3, unit: 'crate' });
  assert.deepEqual(pick(parseListLine('Smirnoff ice 24 cans')), { name: 'Smirnoff ice', quantity: 24, unit: 'can' });
  assert.deepEqual(pick(parseListLine('Red wine: 10')), { name: 'Red wine', quantity: 10, unit: null });
  assert.deepEqual(pick(parseListLine('Jameson ×4')), { name: 'Jameson', quantity: 4, unit: null });
  assert.deepEqual(pick(parseListLine('Baileys - two bottles')), { name: 'Baileys', quantity: 2, unit: 'bottle' });
  assert.deepEqual(pick(parseListLine('a dozen bottles of Chivita')), { name: 'Chivita', quantity: 12, unit: 'bottle' });
  assert.deepEqual(pick(parseListLine('Heineken 3ctns')), { name: 'Heineken', quantity: 3, unit: 'carton' });
});

test('bullets, numbering, emoji and mixed case are stripped', () => {
  assert.deepEqual(pick(parseListLine('• Hennessy VS x 6')), { name: 'Hennessy VS', quantity: 6, unit: null });
  assert.deepEqual(pick(parseListLine('1. Moet 12 bottles')), { name: 'Moet', quantity: 12, unit: 'bottle' });
  assert.deepEqual(pick(parseListLine('3) Coke 50')), { name: 'Coke', quantity: 50, unit: null });
  assert.deepEqual(pick(parseListLine('🍾🍾 MOET x 6 🥂')), { name: 'MOET', quantity: 6, unit: null });
  assert.deepEqual(pick(parseListLine('- heineken - 2 cartons')), { name: 'heineken', quantity: 2, unit: 'carton' });
  assert.deepEqual(pick(parseListLine('*Gulder* 2 crates')), { name: 'Gulder', quantity: 2, unit: 'crate' }, 'WhatsApp bold');
  assert.equal(parseListLine('✅ Martell VS 4').quantity, 4);
});

test('sizes and pack specs are read, not taken as the quantity', () => {
  assert.deepEqual(pick(parseListLine('Hennessy VS 70cl x 6')), { name: 'Hennessy VS', quantity: 6, unit: null, sizeMl: 700 });
  assert.deepEqual(pick(parseListLine('Coke 1L 10')), { name: 'Coke', quantity: 10, unit: null, sizeMl: 1000 });
  assert.deepEqual(pick(parseListLine('Eva water 1.5L - 5 packs')), { name: 'Eva water', quantity: 5, unit: 'pack', sizeMl: 1500 });
  assert.deepEqual(pick(parseListLine('Heineken 24x33cl 2 cartons')), { name: 'Heineken', quantity: 2, unit: 'carton', sizeMl: 330, packSize: 24 });
  assert.deepEqual(pick(parseListLine('2 cartons of 12 Fanta')), { name: 'Fanta', quantity: 2, unit: 'carton', packSize: 12 });
  assert.equal(parseListLine('Coke 50cl').quantity, null, 'a size alone is not a quantity');
  assert.equal(parseListLine('Coke 50cl').sizeMl, 500);
});

test('age statements stay in the name', () => {
  assert.deepEqual(pick(parseListLine('Glenfiddich 12 years x 2')), { name: 'Glenfiddich 12 Years', quantity: 2, unit: null });
  assert.deepEqual(pick(parseListLine('Macallan 18yo 1 bottle')), { name: 'Macallan 18 Years', quantity: 1, unit: 'bottle' });
});

test('headers, greetings and lines without a drink are skipped', () => {
  for (const line of ['Hi guys', 'Good morning sir', 'Drinks for Saturday:', "Drinks for Tunde's 40th 🎉", 'List for the wedding', 'Thanks 🙏', '🎉🎉', '----', 'Hi', '50']) assert.equal(parseListLine(line), null, line);
  assert.deepEqual(pick(parseListLine('Moet')), { name: 'Moet', quantity: null, unit: null });
});

test('parseList splits lines and commas, caps at the request limit', () => {
  const { lines } = parseList('Drinks:\nHennessy x 6, Moet x 12; Coke 50\n\nwater 1,000');
  assert.deepEqual(lines.map(line => [line.name, line.quantity]), [['Hennessy', 6], ['Moet', 12], ['Coke', 50], ['water', 1000]]);
  const many = parseList(Array.from({ length: 25 }, (_, index) => `Drink ${index} x 2`).join('\n'));
  assert.equal(many.lines.length, MAX_LIST_LINES);
  assert.equal(many.extra, 5);
});

const candidate = (name, sizes = [{ label: '75cl', volumeMl: 750, price: 10000 }], extra = {}) =>
  ({ productId: name.toLowerCase().replace(/\W+/g, '-'), slug: name.toLowerCase().replace(/\W+/g, '-'), name, sizes, packs: [], ...extra });

test('matching forgives shorthand, accents and typos', () => {
  assert.equal(matchScore('Coke', 'Coca-Cola Original'), 1);
  assert.equal(matchScore('Moet', 'Moët & Chandon Brut Impérial Champagne'), 1);
  assert.equal(matchScore('Hennesy VS', 'Hennessy Very Special (V.S.) Cognac'), 1);
  assert.equal(matchScore('water', 'Eva Premium Table Water'), 1);
  assert.equal(matchScore('water', 'Schweppes Soda Water'), 0.5);
  assert.equal(matchScore('Star lager', 'Guinness Foreign Extra Stout'), 0);
});

test('rankCandidates prefers the plain bottle and drops weak matches', () => {
  const ranked = rankCandidates('Hennessy VS', [
    candidate('Hennessy VS Gold Limited Edition Cognac'),
    candidate('Hennessy VSOP Cognac'),
    candidate('Hennessy Very Special (V.S.) Cognac'),
    candidate('Hennessy XO Cognac'),
  ]);
  assert.equal(ranked[0].name, 'Hennessy Very Special (V.S.) Cognac');
  assert.ok(!ranked.some(entry => entry.name === 'Hennessy XO Cognac'));
  assert.deepEqual(rankCandidates('Star lager', [candidate('Heineken Original Premium Lager Beer'), candidate('Ciroc Original Vodka')]), []);
  assert.deepEqual(rankCandidates('water', [candidate('Schweppes Soda Water'), candidate('Eva Premium Table Water')]).map(entry => entry.name), ['Eva Premium Table Water']);
  assert.deepEqual(rankCandidates('Moet', [candidate('Moet No Sizes', [])]), [], 'nothing to buy → no match');
});

test('rankCandidates: limited, collector and anniversary editions lose ties to the standard bottle', () => {
  // The live catalogue has no plain "Hennessy XO": Kim Jones has the fewest
  // extra words, so it used to win "Hennesy XO".
  const xo = [
    candidate('Hennessy XO Kim Jones Version'),
    candidate('Hennessy XO La Carafe High Energy'),
    candidate('Hennessy XO Cognac with Gift Pack'),
  ];
  assert.equal(rankCandidates('Hennesy XO', xo)[0].name, 'Hennessy XO Cognac with Gift Pack');
  assert.equal(rankCandidates('Hennesy XO', xo).at(-1).name, 'Hennessy XO Kim Jones Version');
  const names = line => rankCandidates(line, [
    candidate('Johnnie Walker Blue Label Limited Edition'),
    candidate("Johnnie Walker Blue Label Collector's Edition"),
    candidate('Johnnie Walker Blue Label 200th Anniversary'),
    candidate('Johnnie Walker Blue Label Blended Scotch Whisky Gift Box'),
  ]).map(entry => entry.name);
  assert.equal(names('JW Blue Label')[0], 'Johnnie Walker Blue Label Blended Scotch Whisky Gift Box');
  // Asking for the edition still finds it.
  assert.equal(names('Blue Label anniversary')[0], 'Johnnie Walker Blue Label 200th Anniversary');
  // A better match still beats a plainer one — editions only lose ties.
  assert.equal(rankCandidates('Moet Ice', [candidate('Moet Brut Imperial'), candidate('Moet Ice Imperial Limited Edition')])[0].name, 'Moet Ice Imperial Limited Edition');
});

test('closestCandidates: a not-found line still offers the same brand', () => {
  const shop = [
    candidate('Hennessy VSOP Cognac'),
    candidate('Martell Blue Swift'),
    candidate('Martell VS'),
    candidate('Martell XO'),
    candidate('Martell Chanteloup XXO'),
    candidate('Meukow VSOP Superior Cognac'),
  ];
  // "martell vsop" is not in the shop: no match, but Martells are the closest.
  assert.deepEqual(rankCandidates('martell vsop', shop), []);
  const closest = closestCandidates('martell vsop', shop).map(entry => entry.name);
  assert.deepEqual(closest, ['Martell Blue Swift', 'Martell VS', 'Martell XO', 'Martell Chanteloup XXO']);
  // No brand in the shop → fall back to anything sharing a word.
  assert.deepEqual(closestCandidates('Courvoisier VSOP', shop).map(entry => entry.name), ['Hennessy VSOP Cognac', 'Meukow VSOP Superior Cognac']);
  assert.deepEqual(closestCandidates('Gulder', shop), []);
  assert.equal(closestCandidates('martell', shop, 2).length, 2, 'limit');
  assert.deepEqual(closestCandidates('Moet', [candidate('Moet No Sizes', [])]), [], 'nothing to buy → not offered');
});

test('searchQueries widen from the full line to a typo-proof prefix', () => {
  assert.deepEqual(searchQueries('Hennesy VS'), ['hennesy vs', 'hennesy', 'henn']);
  assert.deepEqual(searchQueries('Coke'), ['coca-cola', 'coca']);
  assert.deepEqual(searchQueries('Moet'), ['moet']);
});

test('chooseSize: stated size, cans, then the standard bottle', () => {
  const coke = candidate('Coca-Cola Original', [{ label: '1L (PET)', volumeMl: 1000, price: 900 }, { label: '600ml (PET)', volumeMl: 600, price: 600 }, { label: 'Can 330ml', volumeMl: 330, price: 500 }]);
  assert.equal(chooseSize(coke, { sizeMl: 600, unit: null }), 1);
  assert.equal(chooseSize(coke, { unit: 'can' }), 2);
  assert.equal(chooseSize(coke, { unit: null }), 0);
  const henny = candidate('Hennessy VS', [{ label: '37.5cl', volumeMl: 375, price: 1 }, { label: '70cl', volumeMl: 700, price: 2 }]);
  assert.equal(chooseSize(henny, { unit: null }), 1);
  assert.equal(chooseSize(henny, { sizeMl: 1750, unit: null }), 1, 'a size the shop lacks → the nearest it has');
  assert.equal(chooseSize(coke, { sizeMl: 500, unit: null }), 1, '50cl → 60cl, not the 1L');
});

test('listLineToItem: cartons become bottles only when the pack size is known; never a price', () => {
  const heineken = candidate('Heineken Lager', [{ label: 'Can 330ml', volumeMl: 330, price: 1100 }], { packs: [{ packSize: 24, bottleMl: 330 }], image: 'https://img/h.jpg' });
  const cartons = listLineToItem(parseListLine('2 cartons Heineken'), heineken);
  assert.deepEqual(cartons, { name: 'Heineken Lager', productId: 'heineken-lager', slug: 'heineken-lager', image: 'https://img/h.jpg', size: 'Can 330ml', unit: 'cans', quantity: '48' });
  assert.ok(!('price' in cartons) && !('sizes' in cartons));
  const noPack = listLineToItem(parseListLine('2 cartons Heineken'), { ...heineken, packs: [] });
  assert.equal(noPack.unit, 'cases');
  assert.equal(noPack.quantity, '2');
  assert.match(noPack.size, /cartons, pack size to confirm/);
  const stated = listLineToItem(parseListLine('Heineken 24x33cl 2 cartons'), { ...heineken, packs: [] });
  assert.equal(stated.quantity, '48');
  const unmatched = listLineToItem(parseListLine('Gulder 2 crates'), null);
  assert.deepEqual(unmatched, { name: 'Gulder', size: 'crates, pack size to confirm', unit: 'cases', quantity: '2' });
  assert.equal(listLineToItem(parseListLine('Moet'), candidate('Moet Brut')).quantity, '1', 'no number → 1');
  assert.equal(listLineToItem(parseListLine('Moet x 6'), candidate('Moet Brut'), 0, 9).quantity, '9', 'edited quantity wins');
});

test('mergeListItems merges duplicates, replaces on request, caps at 20', () => {
  const existing = [{ id: 'bottle-1', name: 'Moet Brut', productId: 'moet-brut', size: '75cl', unit: 'bottles', quantity: '2' }];
  const rows = [{ name: 'Moet Brut', productId: 'moet-brut', size: '75cl', unit: 'bottles', quantity: '6' }, { name: 'Gulder', size: '', unit: 'cases', quantity: '2' }];
  const added = mergeListItems(existing, rows);
  assert.deepEqual(added.items.map(item => [item.id, item.name, item.quantity]), [['bottle-1', 'Moet Brut', '8'], ['bottle-2', 'Gulder', '2']]);
  const replaced = mergeListItems(existing, rows, true);
  assert.deepEqual(replaced.items.map(item => [item.id, item.quantity]), [['bottle-1', '6'], ['bottle-2', '2']]);
  const full = mergeListItems([], Array.from({ length: 22 }, (_, index) => ({ name: `Drink ${index}`, size: '', unit: 'bottles', quantity: '1' })));
  assert.equal(full.items.length, 20);
  assert.equal(full.dropped, 2);
});

test('pack offers from the product page price "2 packs of martell" by the pack size', () => {
  // The by-slug payload shape: Martell VS 70cl packs of 6 at 49,100 a bottle.
  const info = packInfoFromProduct({ availableAt: [{ sizes: [
    { size: '70cl', pricing: { websitePrice: 51400, packThreshold: 6, packUnitPrice: 49100 } },
    { size: '35cl', pricing: { websitePrice: 30000, packThreshold: 1, packUnitPrice: null } },
  ] }] });
  assert.deepEqual(info, { '70cl': { packSize: 6, packPrice: 49100 } }, 'a pack of 1 is no pack');
  assert.deepEqual(packInfoFromProduct(null), {});

  const martell = withPackInfo(candidate('Martell VS', [{ label: '70cl', volumeMl: 700, price: 51400 }], { packs: [] }), info);
  const row = listLineToItem(parseListLine('2 packs of martell'), martell);
  assert.equal(row.unit, 'bottles');
  assert.equal(row.quantity, '12', '2 packs × 6');
  assert.ok(!/confirm/.test(row.size));
  assert.equal(unitPriceFor(martell.sizes[0], 12), 49100, 'pack price from the pack size up');
  assert.equal(unitPriceFor(martell.sizes[0], 5), 51400, 'below the pack size: the bottle price');
  assert.equal(12 * unitPriceFor(martell.sizes[0], 12), 589200);

  // A stated pack ("24x33cl") still wins over the shop's pack size.
  assert.equal(listLineToItem(parseListLine('Martell 70cl 12x70cl 2 cartons'), martell).quantity, '24');
  // Pack size known but no cheaper pack price: priced at the bottle price.
  const plain = withPackInfo(candidate('Glenfiddich 12', [{ label: '70cl', volumeMl: 700, price: 60600 }], { packs: [] }), { '70cl': { packSize: 12, packPrice: 61000 } });
  assert.equal(plain.sizes[0].packSize, 12);
  assert.equal(plain.sizes[0].packPrice, undefined, 'a pack price that is not cheaper is ignored');
  assert.deepEqual(pick(parseListLine('2 carton on glenfiddich 16 years')), { name: 'glenfiddich 16 Years', quantity: 2, unit: 'carton' }, '"on" typo for "of"');
  assert.equal(listLineToItem(parseListLine('2 carton on glenfiddich 12 years'), plain).quantity, '24');
  assert.equal(unitPriceFor(plain.sizes[0], 24), 60600);
  // No pack info at all: unchanged, pack size still to confirm.
  assert.equal(withPackInfo(martell, undefined), martell);
  assert.match(listLineToItem(parseListLine('2 packs of martell'), candidate('Martell VS', [{ label: '70cl', volumeMl: 700, price: 51400 }], { packs: [] })).size, /confirm/);
});

test('a different age statement is not a match', () => {
  assert.equal(matchScore('glenfiddich 16 years', 'Glenfiddich 18 Years Old'), 0);
  assert.equal(matchScore('Macallan 12', 'The Macallan 18 Years Old Sherry Oak'), 0);
  assert.ok(matchScore('glenfiddich 12 years', 'Glenfiddich 12 Years Single Malt Scotch Whisky') >= 0.6);
  assert.ok(matchScore('glenfiddich 16 years', 'Glenfiddich Single Malt') > 0, 'no age on the product: still scored on words');
});
