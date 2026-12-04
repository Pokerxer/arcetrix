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


const { budgetFit, tierPlan, guestsCovered, fillVolume, byValue } = load('occasionBudgetFit.ts');
const { productLineCost } = load('occasionBudgetPlan.ts');
const { plannedCategories, linesPatch, chosenRows } = load('wizardProductPicks.ts');
const { livePlanLines, planningInputKey } = load('wizardLivePlan.ts');
const { initialWizardState } = load('wizardState.ts');

const offer = (key, id, price, extra = {}) => ({ key, id, name: `${key} ${id}`, volumeMl: 750, price, stock: 10000, ...extra });
// More brands than the 6 a category starts with, so tiers and upgrades have room to step.
const wine = [8000, 9000, 10000, 11000, 12000, 14000, 17000, 20000, 25000, 30000, 38000, 45000].map((price, index) => offer('red-wine', `w${index + 1}`, price));
const gin = [15000, 16000, 18000, 20000, 25000, 30000, 35000, 40000].map((price, index) => offer('gin', `g${index + 1}`, price));
const water = [offer('water', 'h1', 300, { volumeMl: 500 }), offer('water', 'h2', 400, { volumeMl: 500 })];
const plan = [
  { key: 'red-wine', label: 'Red wine', plannedMl: 60 * 750, offers: wine },
  { key: 'gin', label: 'Gin', plannedMl: 12 * 750, offers: gin },
  { key: 'water', label: 'Water', plannedMl: 200 * 500, offers: water },
];
const ml = line => line.rows.reduce((s, r) => s + r.units * r.offer.volumeMl, 0);
const cheapest = plan.reduce((sum, c) => sum + productLineCost(byValue(c.offers)[0], Math.ceil(c.plannedMl / 750)), 0);

test('tiers keep the same volume and rise in price good → better → best', () => {
  const [good, better, best] = ['good', 'better', 'best'].map(t => tierPlan(plan, t));
  for (const tier of [good, better, best]) for (const line of tier.lines) assert.ok(ml(line) >= line.plannedMl, `${line.key} covered`);
  assert.ok(good.cost < better.cost && better.cost < best.cost, `${good.cost} < ${better.cost} < ${best.cost}`);
  assert.ok(!JSON.stringify(good.lines.map(l => l.rows.map(r => r.units))).includes('NaN'));
});

test('a roomy budget keeps every quantity and steps brands up without going over', () => {
  const budget = tierPlan(plan, 'better').cost + 50000;
  const fit = budgetFit(plan, budget);
  assert.equal(fit.mode, 'upgraded');
  assert.ok(fit.cost <= budget, 'never over');
  assert.ok(fit.cost > tierPlan(plan, 'good').cost, 'used the headroom');
  for (const line of fit.lines) assert.ok(line.fittedMl >= line.plannedMl, `${line.key} full volume`);
});

test('a tight budget drops to the single cheapest brand before cutting volume', () => {
  const variety = tierPlan(plan, 'good').cost;
  const fit = budgetFit(plan, variety - 1);
  assert.equal(fit.mode, 'full');
  for (const line of fit.lines) { assert.ok(line.fittedMl >= line.plannedMl); assert.equal(line.rows.length, 1); }
  assert.ok(fit.cost <= variety - 1);
});

test('over budget: volume cut proportionally, water kept, total lands close to the cap', () => {
  const budget = Math.round(cheapest * 0.6);
  const fit = budgetFit(plan, budget);
  assert.equal(fit.mode, 'reduced');
  assert.ok(fit.cost <= budget, `${fit.cost} <= ${budget}`);
  const water = fit.lines.find(l => l.key === 'water');
  assert.ok(water.fittedMl >= water.plannedMl, 'water is not cut while other drinks can be');
  const ratios = fit.lines.filter(l => l.key !== 'water').map(l => l.fittedMl / l.plannedMl);
  assert.ok(Math.max(...ratios) - Math.min(...ratios) < 0.15, `shortfall spread evenly: ${ratios}`);
  assert.ok(ratios.every(r => r < 1), 'every alcohol line shows a cut');
  // no single cheapest bottle could still be added without passing the cap
  assert.ok(budget - fit.cost < 15000, `left ${budget - fit.cost} unspent`);
});

test('budget below even the water → water scaled, never above the cap; zero budget → impossible', () => {
  const fit = budgetFit(plan, 20000);
  assert.ok(fit.cost <= 20000);
  assert.ok(fit.lines.filter(l => l.key !== 'water').every(l => l.rows.length === 0));
  assert.equal(budgetFit(plan, 0).mode, 'impossible');
});

test('fillVolume: stock caps pour onto other brands; cases are taken when they cost no more', () => {
  const rows = fillVolume(10 * 750, [offer('gin', 'a', 1000, { stock: 2 }), offer('gin', 'b', 1200)]);
  assert.equal(rows.find(r => r.offer.id === 'a').units, 2);
  assert.ok(rows.reduce((s, r) => s + r.units * 750, 0) >= 7500);
  const cased = fillVolume(11 * 750, [offer('gin', 'c', 1000, { packSize: 6, packPrice: 4500 })]);
  assert.equal(cased[0].units, 12, '2 cases (9,000) beat 1 case + 5 bottles (9,500)');
});

test('guestsCovered', () => {
  assert.equal(guestsCovered(500000, 1000000, 100), 50);
  assert.equal(guestsCovered(0, 1000, 10), 0);
});

test('wizard bridge: plan ignores picks, apply replaces every pick and carries no prices', () => {
  const base = { ...initialWizardState, occasion: 'weddings', guests: '100', children: '0', hours: '4', categories: ['red-wine', 'gin'], items: [], buildMode: 'suggestions' };
  const sample = [...wine, ...gin];
  const before = plannedCategories(base, sample);
  const fit = budgetFit(before, 300000);
  assert.equal(fit.mode, 'reduced');
  const patch = linesPatch({ ...base, productQuantities: { stale: 9 }, productPicks: { stale: { key: 'gin', name: 'Old', volumeMl: 750 } } }, fit.lines);
  assert.equal(patch.productQuantities.stale, 0, 'stale pick zeroed');
  const applied = { ...base, ...patch, productInputsKey: planningInputKey(base) };
  assert.ok(!JSON.stringify(patch).includes('8000'), 'no prices in picks');
  const after = plannedCategories(applied, sample);
  assert.deepEqual(after.map(c => c.plannedMl), before.map(c => c.plannedMl), 'the plan target is unchanged by the applied fit');
  const redLine = livePlanLines(applied).find(l => l.key === 'red-wine');
  assert.equal(chosenRows(applied, redLine, sample).reduce((s, r) => s + r.units, 0), fit.lines.find(l => l.key === 'red-wine').rows.reduce((s, r) => s + r.units, 0));
});

test('a stock-limited cheapest brand spills onto the next brand instead of cutting the drink', () => {
  const juice = [offer('juice', 'j1', 1000, { stock: 4 }), offer('juice', 'j2', 1500), offer('juice', 'j3', 3000)];
  const cats = [{ key: 'juice', label: 'Juice', plannedMl: 40 * 750, offers: juice }];
  const full = budgetFit(cats, 1e9);
  assert.ok(full.lines[0].fittedMl >= 40 * 750, 'full volume despite stock 4');
  const tight = budgetFit(cats, 30000);
  assert.equal(tight.mode, 'reduced');
  assert.ok(tight.cost <= 30000);
  assert.equal(tight.lines[0].rows.find(r => r.offer.id === 'j1').units, 4, 'cheap stock used first');
  assert.ok(tight.lines[0].fittedMl > 20 * 750, `cut spread, not a -90% gap: ${tight.lines[0].fittedMl / 750}`);
  assert.ok(tierPlan(cats, 'good').lines[0].fittedMl >= 40 * 750);
});

test('a restored session keeps brand picks live (productInputsKey survives the round trip)', () => {
  const store = new Map();
  global.window = { sessionStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) } };
  try {
    const { readWizardState, writeWizardState } = load('wizardState.ts');
    const base = { ...initialWizardState, occasion: 'weddings', guests: '100', children: '0', hours: '4', categories: ['red-wine'], buildMode: 'suggestions' };
    writeWizardState(base);
    const normalised = readWizardState(); // the shell signs picks against restored-shape state
    const state = { ...normalised, productPicks: { w1: { key: 'red-wine', name: 'Wine w1', volumeMl: 750 } }, productQuantities: { w1: 12 }, productInputsKey: planningInputKey(normalised) };
    writeWizardState(state);
    const restored = readWizardState();
    assert.equal(restored.productInputsKey, state.productInputsKey);
    assert.equal(livePlanLines(restored).find(l => l.key === 'red-wine').bottles, 12, 'the pick is still the list');
  } finally { delete global.window; }
});

test('fillVolume rounds up to the pack-rate threshold when that costs no more', () => {
  const cheap = offer('beer', 'p', 1000, { packUnitPrice: 800, packThreshold: 24 });
  const rows = fillVolume(20 * 750, [cheap]);
  assert.equal(rows[0].units, 24, '24 at the pack rate (₦19,200) beats 20 singles (₦20,000)');
  assert.equal(productLineCost(cheap, rows[0].units), 19200);
});
