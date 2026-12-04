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
const { budgetPlan } = load('occasionBudgetPlan.ts');
const base = { guests: 100, children: 20, hours: 4, alcoholPct: 60, pace: 'mixed', categories: ['beer', 'red-wine', 'gin', 'water', 'juice'] };

test('duration curve: 2 first-hour drinks + 1/hour, half-rate after 6, paced; 1h < 4h < 12h', () => {
  assert.equal(alcoholServingsPerDrinker(1), 2);
  assert.equal(alcoholServingsPerDrinker(4), 5);
  assert.equal(alcoholServingsPerDrinker(6), 7);
  assert.equal(alcoholServingsPerDrinker(12), 10);
  assert.equal(alcoholServingsPerDrinker(4, 'relaxed'), 3.75);
  assert.equal(alcoholServingsPerDrinker(4, 'lively'), 6.25);
  assert.ok(alcoholServingsPerDrinker(1) < alcoholServingsPerDrinker(4));
  assert.ok(alcoholServingsPerDrinker(4) < alcoholServingsPerDrinker(12));
});

test('adult drinker percentage applies to adults only (children excluded)', () => {
  // 300 guests, 50 children → 250 adults; 60% drinkers → 150 → pool 150 × 5 = 750
  const adults = categoryPlan({ ...base, guests: 300, children: 50, categories: ['whisky'], bufferPct: 0 });
  assert.equal(adults.find(x => x.key === 'whisky').servings, 750);
  const mild = categoryPlan({ ...base, guests: 300, children: 50, alcoholPct: 40, categories: ['whisky'], bufferPct: 0 });
  assert.equal(mild.find(x => x.key === 'whisky').servings, 500);
  const full = categoryPlan({ ...base, guests: 300, children: 50, alcoholPct: 100, categories: ['whisky'], bufferPct: 0 });
  assert.equal(full.find(x => x.key === 'whisky').servings, 1250);
});

test('children never supply alcohol or caffeine; all-children has water', () => {
  const lines = categoryPlan({ ...base, children: 100 });
  assert.ok(lines.filter(x => x.alcoholic).every(x => x.servings === 0));
  assert.ok(lines.find(x => x.key === 'water').servings > 0);
  assert.equal(categoryPlan({ ...base, children: 100, categories: ['energy-drinks'] }).find(x => x.key === 'energy-drinks').servings, 0);
});

test('zero alcohol; gender invariant; fractional hours supported', () => {
  assert.ok(categoryPlan({ ...base, alcoholPct: 0 }).filter(x => x.alcoholic).every(x => x.units === 0));
  assert.deepEqual(categoryPlan({ ...base, menPct: 0 }), categoryPlan({ ...base, menPct: 100 }));
  assert.ok(categoryPlan({ ...base, hours: 1.5 }).length > 0);
});

test('whisky alone covers the full estimated demand — no 20% cap', () => {
  const whisky = overrides => categoryPlan({ ...base, categories: ['whisky'], bufferPct: 0, ...overrides }).find(x => x.key === 'whisky');
  // 48 drinkers × 5 servings = 240 servings of 45ml → ceil(240×45/750) = 15 bottles
  assert.equal(whisky({ hours: 4 }).servings, 240);
  assert.equal(whisky({ hours: 4 }).units, 15);
  // 12h marathon: 48 × 10 = 480 → 29 bottles
  assert.equal(whisky({ hours: 12 }).servings, 480);
  assert.equal(whisky({ hours: 12 }).units, 29);
  assert.equal(whisky({ alcoholPct: 0 }).units, 0);
  assert.equal(whisky({ children: 100 }).units, 0);
});

test('adding vodka redistributes spirits demand; adding wine shifts it to wine', () => {
  const pair = categoryPlan({ ...base, categories: ['whisky', 'vodka'], bufferPct: 0 });
  const whiskyServings = pair.find(x => x.key === 'whisky').servings;
  const vodkaServings = pair.find(x => x.key === 'vodka').servings;
  // pool never multiplied: still 240 total; whisky leans slightly over vodka
  assert.ok(Math.abs(whiskyServings + vodkaServings - 240) < 1e-8);
  assert.ok(whiskyServings > vodkaServings);
  // wine alone carries the pool at 150ml glasses: 240 → 48 bottles
  const wine = categoryPlan({ ...base, categories: ['red-wine'], bufferPct: 0 });
  assert.equal(wine.find(x => x.key === 'red-wine').servings, 240);
  assert.equal(wine.find(x => x.key === 'red-wine').units, 48);
});

test('wine and spirits split the researched bar weights in a mixed selection', () => {
  // beer 30 / wine 50 / spirits 20 of 240: beer 72, red-wine 120, gin 48
  const mixed = categoryPlan({ ...base, categories: ['beer', 'red-wine', 'gin'], bufferPct: 0 });
  const byKey = Object.fromEntries(mixed.filter(x => x.alcoholic).map(x => [x.key, x.servings]));
  assert.equal(byKey.beer, 72);
  assert.equal(byKey['red-wine'], 120);
  assert.equal(byKey.gin, 48);
  assert.equal(mixed.filter(x => x.alcoholic).reduce((s, x) => s + x.servings, 0), 240);
  const units = Object.fromEntries(mixed.filter(x => x.alcoholic).map(x => [x.key, x.units]));
  assert.equal(units.beer, 72, 'one beer drink = one 330ml bottle');
  assert.equal(units['red-wine'], Math.ceil(120 * 150 / 750));
  assert.equal(units.gin, Math.ceil(48 * 45 / 750));
});

test('adding white wine divides the wine allocation; totals unchanged', () => {
  const before = categoryPlan({ ...base, categories: ['gin', 'red-wine'], bufferPct: 0 });
  const after = categoryPlan({ ...base, categories: ['gin', 'red-wine', 'white-wine'], bufferPct: 0 });
  const ginBefore = before.find(x => x.key === 'gin').servings;
  const ginAfter = after.find(x => x.key === 'gin').servings;
  assert.ok(Math.abs(ginBefore - ginAfter) < 1e-8);
  const red = after.find(x => x.key === 'red-wine').servings;
  const white = after.find(x => x.key === 'white-wine').servings;
  // wine share divided in two, red leaning 1.2 vs white 0.8 (drinks.ng weights)
  assert.ok(Math.abs(red + white - before.find(x => x.key === 'red-wine').servings) < 1e-8);
  assert.ok(red > white);
});

test('beer-only and ready-to-drink-only selections each cover full demand with real container sizes', () => {
  const beer = categoryPlan({ ...base, categories: ['beer'], bufferPct: 0 }).find(x => x.key === 'beer');
  assert.equal(beer.servings, 240);
  assert.equal(beer.units, 240, 'one beer drink = one 330ml bottle');
  assert.equal(beer.unitMl, 330);
  const rtd = categoryPlan({ ...base, categories: ['cocktails'], bufferPct: 0 }).find(x => x.key === 'cocktails');
  // one 250ml can = one drink, not a 750ml bottle of concentrated spirits
  assert.equal(rtd.unitMl, 250);
  assert.equal(rtd.units, 240);
  assert.equal(servingSize('cocktails').servingMl, 250);
  assert.equal(servingSize('whisky').servingMl, 45);
  assert.equal(servingSize('water').unitMl, 500);
});

test('one shared alcohol pool, custom weights, buffer and serving sizes', () => {
  const lines = categoryPlan({ ...base, bufferPct: 0 });
  assert.ok(Math.abs(lines.filter(x => x.alcoholic).reduce((s, x) => s + x.servings, 0) - 240) < 1e-8);
  const wine = lines.find(x => x.key === 'red-wine');
  assert.equal(wine.units, Math.ceil(wine.servings * 150 / 750));
  const preferred = categoryPlan({ ...base, weights: { beer: 0, 'red-wine': 100, gin: 0 }, bufferPct: 0 });
  assert.equal(preferred.find(x => x.key === 'red-wine').servings, 240);
  assert.equal(preferred.find(x => x.key === 'beer').servings, 0);
});

test('champagne and sparkling share one toast, deducted from the pool', () => {
  const total = lines => lines.filter(x => ['champagne', 'sparkling-wine'].includes(x.key)).reduce((s, x) => s + x.servings, 0);
  const plan = overrides => categoryPlan({ ...base, categories: ['champagne', 'sparkling-wine'], bufferPct: 0, ...overrides });
  // one 90ml toast per drinker (48), independent of hours
  assert.equal(total(plan({ hours: 4 })), 48);
  assert.equal(total(plan({ hours: 12 })), 48);
  assert.equal(total(plan({ hours: 1, pace: 'relaxed' })), 48);
  assert.equal(total(plan({ categories: ['champagne'] })), 48);
  assert.equal(plan({})[0].servingMl, 90);
  assert.equal(total(plan({ children: 100 })), 0);
  assert.equal(total(plan({ alcoholPct: 0 })), 0);
  // bar mode: sparkling joins the shared pool at wine weights (150ml serves)
  assert.equal(total(plan({ sparklingService: 'bar' })), 240);
  assert.equal(plan({ sparklingService: 'bar' })[0].servingMl, 150);
});

test('toast replaces bar servings instead of adding a second alcohol allowance', () => {
  for (const hours of [1, 4, 12]) {
    const lines = categoryPlan({ ...base, hours, categories: ['whisky', 'champagne', 'beer', 'red-wine'], bufferPct: 0 });
    assert.ok(Math.abs(lines.filter(x => x.alcoholic).reduce((s, x) => s + x.servings, 0) - 48 * alcoholServingsPerDrinker(hours)) < 1e-8);
    // toast (48) is deducted before bar weights apply
    const whiskyLine = lines.find(x => x.key === 'whisky');
    assert.ok(whiskyLine.servings < 48 * alcoholServingsPerDrinker(hours));
  }
});

test('invalid inputs do not produce NaN or quantities; zero guests has no water', () => {
  for (const guests of [NaN, Infinity, -1, 0]) assert.deepEqual(categoryPlan({ ...base, guests }), []);
  assert.deepEqual(categoryPlan({ ...base, hours: NaN }), []);
  assert.deepEqual(categoryPlan({ ...base, children: NaN }), []);
});

test('all-zero preferences stay zero; adding alcohol categories does not multiply demand', () => {
  const input = { ...base, bufferPct: 0, categories: ['beer', 'gin', 'red-wine'], weights: { beer: 0, gin: 0, 'red-wine': 0 } };
  assert.ok(categoryPlan(input).filter(x => x.alcoholic).every(x => x.servings === 0));
  const total = categories => categoryPlan({ ...base, categories, bufferPct: 0 }).filter(x => x.alcoholic).reduce((s, x) => s + x.servings, 0);
  assert.ok(Math.abs(total(['beer']) - total(['beer', 'gin', 'red-wine'])) < 1e-8);
});

test('alcohol-free selection gives all adults the full refreshment rate', () => {
  const a = categoryPlan({ ...base, categories: ['water', 'juice'], alcoholPct: 100 });
  const b = categoryPlan({ ...base, categories: ['water', 'juice'], alcoholPct: 0 });
  assert.deepEqual(a, b);
});

test('energy drinks require stated adult interest and never inherit refreshment demand', () => {
  assert.equal(categoryPlan({ ...base, categories: ['energy-drinks'], weights: { 'energy-drinks': 100 } }).find(x => x.key === 'energy-drinks').units, 0);
  for (const hours of [1, 4, 12]) {
    const plan = categoryPlan({ ...base, hours, categories: ['energy-drinks'] });
    assert.equal(plan.find(x => x.key === 'energy-drinks').units, 0);
  }
  const plain = categoryPlan({ ...base, categories: ['soft-drinks', 'juice'] });
  const withEnergy = categoryPlan({ ...base, categories: ['soft-drinks', 'juice', 'energy-drinks'] });
  for (const key of ['soft-drinks', 'juice']) assert.equal(plain.find(x => x.key === key).units, withEnergy.find(x => x.key === key).units);
});

test('energy uses participating adults per event, actual can size and buffer, never children/hours', () => {
  const energy = overrides => categoryPlan({ ...base, categories: ['energy-drinks'], energyDrinkersPct: 10, bufferPct: 0, ...overrides }).find(x => x.key === 'energy-drinks');
  assert.equal(energy({ hours: 1 }).units, 8);
  assert.equal(energy({ hours: 12 }).units, 8);
  assert.equal(energy({ children: 100 }).units, 0);
  assert.equal(energy({ bufferPct: 10 }).units, 9);
  assert.equal(energy({}).unitMl, 250);
});

test('per-type adjustments scale a whole type inside the shared pool', () => {
  // spirits ×2: each spirit member doubles; water is untouched
  const scaled = categoryPlan({ ...base, categories: ['whisky', 'water'], bufferPct: 0, typeScales: { spirits: 2 } });
  assert.equal(scaled.find(x => x.key === 'whisky').servings, 480);
  assert.equal(scaled.find(x => x.key === 'whisky').units, 29);
  assert.equal(scaled.find(x => x.key === 'water').servings, 400, 'water keeps its own type scale');
  assert.match(scaled.find(x => x.key === 'whisky').math, /Adjusted ×2 for your spirits preference/);
  // the usual plan is unchanged when no adjustment is given
  assert.equal(categoryPlan({ ...base, categories: ['whisky'], bufferPct: 0 }).find(x => x.key === 'whisky').servings, 240);
  // the adjustment composes with the buffer and clamps to ×0.5–×10
  const clamped = categoryPlan({ ...base, categories: ['whisky'], bufferPct: 10, typeScales: { spirits: 20 } });
  assert.ok(Math.abs(clamped.find(x => x.key === 'whisky').servings - 240 * 10 * 1.1) < 1e-6);
  const atMax = categoryPlan({ ...base, categories: ['whisky'], bufferPct: 10, typeScales: { spirits: 10 } });
  assert.ok(Math.abs(atMax.find(x => x.key === 'whisky').servings - 240 * 10 * 1.1) < 1e-6, '×10 is reachable');
  // mixers pour with spirits, so they inherit the Spirits adjustment
  const withMixers = categoryPlan({ ...base, categories: ['gin', 'mixers'], bufferPct: 0, typeScales: { spirits: 2 } });
  assert.equal(withMixers.find(x => x.key === 'gin').servings, 480);
  assert.equal(withMixers.find(x => x.key === 'mixers').servings, 240 * 150 / 250 * 2, 'mixers follow the spirits adjustment');
  // energy drinks keep their explicit per-event control and never scale
  const energy = categoryPlan({ ...base, categories: ['energy-drinks'], energyDrinkersPct: 10, bufferPct: 0, typeScales: { 'non-alcoholic': 2 } });
  assert.equal(energy.find(x => x.key === 'energy-drinks').units, 8);
  // the sparkling (toast) type scales the one shared toast
  const toastScaled = categoryPlan({ ...base, categories: ['champagne', 'sparkling-wine'], bufferPct: 0, typeScales: { sparkling: 2 } });
  const toastTotal = toastScaled.filter(x => ['champagne', 'sparkling-wine'].includes(x.key)).reduce((s, x) => s + x.servings, 0);
  assert.ok(Math.abs(toastTotal - 96) < 1e-8);
});

test('pack-first allocation: whole packs at the pack price, remainder in singles', () => {
  const { productLineCost, productAllocation, allocationCost } = load('occasionBudgetPlan.ts');
  // wine needs 32 bottles; the brand sells 6-bottle packs at ₦25,200/pack
  // (₦4,000/bottle) and singles at ₦4,500
  const wine = { key: 'wine', id: 's1:z1', name: 'Claret', volumeMl: 750, price: 4500, stock: 100, packSize: 6, packPrice: 25200 };
  // 32 bottles → 5 packs (30) at pack price + 2 singles at bottle price
  assert.equal(productLineCost(wine, 32), 5 * 25200 + 2 * 4500);
  // 6 bottles → exactly one pack, priced as a pack
  assert.equal(productLineCost(wine, 6), 25200);
  // 2 bottles → all singles, no pack
  assert.equal(productLineCost(wine, 2), 9000);
  // 12 bottles → two packs
  assert.equal(productLineCost(wine, 12), 2 * 25200);
  // allocation across a pack-only brand and a single-only brand: 32 = 24 + 8
  const singleBrand = { key: 'wine', id: 's2:z1', name: 'Merlot', volumeMl: 750, price: 4000, stock: 100, packSize: 1, packPrice: 4000 };
  const line = { key: 'wine', label: 'Red wine', alcoholic: true, servings: 32 * 150, servingMl: 150, unitMl: 750, units: 32, math: '' };
  const allocation = productAllocation(line, [wine, singleBrand]);
  const units = allocation.map(a => a.units);
  assert.equal(units[0] + units[1], 32, 'allocation sums to the category amount');
  assert.ok(units[0] > units[1], 'descending weights: first brand leads');
  assert.equal(allocationCost(allocation), productLineCost(wine, units[0]) + productLineCost(singleBrand, units[1]), 'cost uses the pack price for packs');
  // budgetPlan-based single-offer pricing is untouched by pack fields
  assert.equal(productLineCost({ ...wine, packSize: undefined, packPrice: undefined }, 32), 32 * 4500);
});

test('budgetCap turns the stated budget into a working cap', () => {
  const { budgetCap } = load('occasionBudgetPlan.ts');
  // exact amount wins over the band
  assert.equal(budgetCap('1500', '₦250,000 – ₦500,000'), 1500);
  // bands resolve to their upper bound; "Over" has no cap
  assert.equal(budgetCap('', 'Under ₦250,000'), 250000);
  assert.equal(budgetCap(undefined, '₦1,000,000 – ₦2,000,000'), 2000000);
  assert.equal(budgetCap(undefined, 'Over ₦10,000,000'), undefined);
  assert.equal(budgetCap(), undefined);
});

test('per-drink consumption weights differentiate members inside every group', () => {
  const na = categoryPlan({ ...base, categories: ['soft-drinks', 'juice', 'malt-drinks'], bufferPct: 0 });
  const soft = na.find(x => x.key === 'soft-drinks').servings;
  const juice = na.find(x => x.key === 'juice').servings;
  const malt = na.find(x => x.key === 'malt-drinks').servings;
  // drinks.ng coefficients: soft 0.6 > juice 0.3 = malt 0.3
  assert.ok(soft > juice);
  assert.ok(Math.abs(juice - malt) < 1e-8);
  // champagne 1.3 vs sparkling 0.7 of the one shared toast (48 servings)
  const toast = categoryPlan({ ...base, categories: ['champagne', 'sparkling-wine'], bufferPct: 0 });
  assert.ok(Math.abs(toast.find(x => x.key === 'champagne').servings - 31.2) < 1e-8);
  assert.ok(Math.abs(toast.find(x => x.key === 'sparkling-wine').servings - 16.8) < 1e-8);
});

test('actual unit sizes/prices; hard budget cap; missing offers visible', () => {
  const lines = categoryPlan({ ...base, bufferPct: 0 });
  const offers = [{ key: 'water', id: 'water500', name: 'Water', volumeMl: 500, price: 200, stock: 10000 }, { key: 'red-wine', id: 'wine1500', name: 'Wine', volumeMl: 1500, price: 4000, stock: 100 }];
  const full = budgetPlan(lines, offers);
  const wineLine = lines.find(x => x.key === 'red-wine');
  assert.equal(full.lines.find(x => x.key === 'red-wine').requiredUnits, Math.ceil(wineLine.servings * 150 / 1500));
  const tight = budgetPlan(lines, offers, 1000);
  assert.ok(tight.cost <= 1000);
  assert.ok(tight.lines.some(x => x.shortfallServings > 0));
  assert.ok(tight.missing.includes('beer'));
  assert.equal(budgetPlan(lines, offers, 0).cost, 0);
  assert.equal(budgetPlan(lines, offers, -1).cost, 0);
});

test('budget picks a smaller affordable unit, respects stock and decimal NGN prices', () => {
  const water = categoryPlan({ ...base, guests: 1, children: 1, hours: 1, bufferPct: 0, categories: ['water'] });
  const offers = [{ key: 'water', id: 'large', name: 'Large', volumeMl: 1000, price: 1000, stock: 1 }, { key: 'water', id: 'small', name: 'Small', volumeMl: 250, price: 200.10, stock: 2 }];
  const plan = budgetPlan(water, offers, 200.10);
  assert.equal(plan.lines[0].offer.id, 'small');
  assert.equal(plan.cost, 200.10);
  assert.equal(plan.complete, true);
  assert.equal(budgetPlan(water, [{ ...offers[1], stock: 0 }], 1000).complete, false);
  assert.equal(budgetPlan(water, [{ ...offers[1], price: NaN }], 1000).cost, 0);
});

test('large catalogue sizes reduce unit counts without changing servings', () => {
  const whisky = categoryPlan({ ...base, categories: ['whisky'], bufferPct: 0 }).find(x => x.key === 'whisky');
  assert.equal(whisky.units, Math.ceil(whisky.servings * 45 / 750));
  // a 1.75L bottle covers more serves: fewer units for identical demand
  const big = Math.ceil(whisky.servings * 45 / 1750);
  assert.ok(big < whisky.units);
});

test('brandy joins the spirits pool: alone it covers full demand, with whisky it redistributes', () => {
  const brandy = overrides => categoryPlan({ ...base, categories: ['brandy'], bufferPct: 0, ...overrides }).find(x => x.key === 'brandy');
  assert.equal(brandy({ hours: 4 }).servings, 240, 'brandy alone takes the whole shared pool');
  assert.equal(brandy({}).units, Math.ceil(240 * 45 / 750));
  const pair = categoryPlan({ ...base, categories: ['whisky', 'brandy'], bufferPct: 0 });
  const whiskyServings = pair.find(x => x.key === 'whisky').servings;
  const brandyServings = pair.find(x => x.key === 'brandy').servings;
  assert.ok(Math.abs(whiskyServings + brandyServings - 240) < 1e-8, 'pool never multiplied');
  assert.ok(whiskyServings > brandyServings, 'whisky 1.2 leans over brandy 1.0');
});

test('new catalog categories carry real container sizes and adult refreshment shares', () => {
  const input = { ...base, categories: ['cider', 'fortified-wine', 'yogurt-drinks', 'coffee-tea', 'palm-wine', 'bitters', 'rose-wine'], bufferPct: 0 };
  const plan = categoryPlan(input);
  const byKey = Object.fromEntries(plan.map(line => [line.key, line]));
  // port & sherry pour small: 60ml in 750ml bottles
  assert.equal(byKey['fortified-wine'].servingMl, 60);
  assert.equal(byKey['fortified-wine'].unitMl, 750);
  // cider bottles are 500ml; it splits the beer group share by weight
  assert.equal(byKey.cider.unitMl, 500);
  assert.ok(byKey.cider.servings > 0);
  // rosé joins the wine group between red and white
  assert.equal(byKey['rose-wine'].servingMl, 150);
  // yogurt / palm-wine / coffee-tea split the adult refreshment pool
  assert.equal(byKey['yogurt-drinks'].unitMl, 500);
  assert.equal(byKey['palm-wine'].unitMl, 1000);
  assert.equal(byKey['coffee-tea'].servingMl, 200);
  assert.ok(byKey['yogurt-drinks'].servings > byKey['coffee-tea'].servings, 'weights differentiate refreshments');
  // bitters stay inside the adults-only refreshment volume
  assert.equal(byKey.bitters.servingMl, 50);
  assert.equal(byKey.bitters.unitMl, 200);
  assert.ok(byKey.bitters.servings > 0);
  const allChildren = categoryPlan({ ...input, children: 100 });
  assert.equal(allChildren.find(x => x.key === 'bitters').servings, 0, 'bitters never reach children');
});
test('pack listings parse and price pack-first in the allocation', () => {
  const { parsePackListing } = load('../utils/offerPack.ts');
  assert.deepEqual(parsePackListing('12-Pack - 20cl'), { packSize: 12, bottleMl: 200 });
  assert.deepEqual(parsePackListing('Case of 12 - 20cl'), { packSize: 12, bottleMl: 200 });
  assert.deepEqual(parsePackListing('6×75cl'), { packSize: 6, bottleMl: 750 });
  assert.deepEqual(parsePackListing('6 x 75cl'), { packSize: 6, bottleMl: 750 });
  assert.deepEqual(parsePackListing('pack-6'), { packSize: 6 });
  assert.deepEqual(parsePackListing('Pack of 6'), { packSize: 6 });
  assert.equal(parsePackListing('75cl'), null);
});

test('children get kid-safe refreshments (never bitters, palm wine or coffee)', () => {
  const cats = ['soft-drinks', 'juice', 'bitters', 'palm-wine', 'coffee-tea', 'water'];
  const plan = children => Object.fromEntries(categoryPlan({ ...base, guests: 100, children, alcoholPct: 0, bufferPct: 0, categories: cats }).map(x => [x.key, x.servings]));
  const none = plan(0), some = plan(40);
  // 40 children × 200ml × 4h = 32,000ml split over soft drinks (0.6) + juice (0.3)
  const kidMl = (some['soft-drinks'] - none['soft-drinks'] * 60 / 100) * 250 + (some.juice - none.juice * 60 / 100) * 250;
  assert.ok(Math.abs(kidMl - 32000) < 1e-6, `children volume ${kidMl}`);
  for (const adultOnly of ['bitters', 'palm-wine', 'coffee-tea']) assert.ok(Math.abs(some[adultOnly] - none[adultOnly] * 60 / 100) < 1e-6, `${adultOnly} scales with adults only`);
  const allKids = plan(100);
  assert.ok(allKids['soft-drinks'] > 0 && allKids.juice > 0, 'an all-children party still gets soft drinks and juice');
  assert.equal(allKids.bitters, 0);
});

test('allocation follows real bottle sizes; packs only when cheaper; budget funds pack-first', () => {
  const { productAllocation, allocationCost, productLineCost, packSplit, budgetPlan } = load('occasionBudgetPlan.ts');
  // 100 planned 330ml beers = 33L; priced in 60cl bottles that is 55, not 100
  const line = { key: 'beer', label: 'Beer', alcoholic: true, servings: 100, servingMl: 330, unitMl: 330, units: 100, math: '' };
  const big = { key: 'beer', id: 'a', name: 'Big Lager', volumeMl: 600, price: 900, stock: 500 };
  const small = { key: 'beer', id: 'b', name: 'Can Lager', volumeMl: 330, price: 600, stock: 500 };
  const alone = productAllocation(line, [big]);
  assert.equal(alone[0].units, 55);
  const mixed = productAllocation(line, [big, small]);
  const volume = mixed.reduce((s, x) => s + x.units * x.offer.volumeMl, 0);
  assert.ok(volume >= 33000 && volume < 33000 + 600, `covers the volume without double-buying (${volume}ml)`);
  // a pack that costs MORE than its singles is ignored
  const badPack = { ...big, packSize: 12, packPrice: 12 * 900 + 100 };
  assert.equal(packSplit(badPack, 24), null);
  assert.equal(productLineCost(badPack, 24), 24 * 900);
  // budget funds with pack pricing: ₦50,000 buys 60 bottles as 5 cases of ₦9,600 (not 55 singles)
  const cased = { ...big, packSize: 12, packPrice: 9600, stock: 500 };
  const demand = [{ ...line, servings: 200, servingMl: 330 }];
  const quote = budgetPlan(demand, [cased], 50000);
  assert.equal(quote.lines[0].fundedUnits, 5 * 12 + 2, '5 cases + 2 singles fit ₦49,800');
  assert.equal(quote.cost, 5 * 9600 + 2 * 900);
  assert.equal(allocationCost([{ offer: cased, units: 24 }]), 2 * 9600);
});
