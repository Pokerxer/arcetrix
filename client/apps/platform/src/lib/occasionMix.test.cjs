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


const { groupMix, shiftMix, mixPercent, BASE_MIX, sanitizeMix, mixReasons } = load('occasionMix.ts');
const { budgetMix, selectedMixGroups, servingCosts, withMix } = load('wizardMix.ts');
const { planEstimate } = load('wizardProductPicks.ts');
const { livePlanLines, planningInputKey } = load('wizardLivePlan.ts');
const { initialWizardState } = load('wizardState.ts');

const share = (plan, group) => {
  const alcohol = plan.filter(l => l.alcoholic);
  const total = alcohol.reduce((s, l) => s + l.servings, 0);
  return alcohol.filter(l => (group === 'wine' ? ['red-wine', 'white-wine'] : group === 'beer' ? ['beer'] : ['gin', 'whisky']).includes(l.key)).reduce((s, l) => s + l.servings, 0) / total;
};
const input = (extra = {}) => ({ guests: 150, children: 0, hours: 4, pace: 'mixed', alcoholPct: 70, categories: ['red-wine', 'white-wine', 'beer', 'gin', 'whisky', 'water'], ...extra });
const pool = plan => plan.filter(l => l.alcoholic).reduce((s, l) => s + l.servings, 0);

test('a mixed crowd over 3–5 hours keeps the house split', () => {
  assert.deepEqual(groupMix(4, 'mixed'), BASE_MIX);
  assert.deepEqual(groupMix(5, 'mixed'), BASE_MIX);
});

test('crowd pace reshapes the split; the pool still follows pace × hours only', () => {
  const relaxed = categoryPlan(input({ pace: 'relaxed' }));
  const lively = categoryPlan(input({ pace: 'lively' }));
  const mixed = categoryPlan(input());
  assert.ok(share(relaxed, 'wine') > share(mixed, 'wine') && share(mixed, 'wine') > share(lively, 'wine'), 'relaxed sips wine');
  assert.ok(share(lively, 'beer') > share(mixed, 'beer') && share(lively, 'spirits') > share(mixed, 'spirits'), 'lively leans beer + spirits');
  assert.ok(Math.abs(pool(lively) / pool(mixed) - 1.25) < 0.01, 'the split never changes the pool size');
});

test('long events move later rounds from spirits to beer and wine (capped at 9h)', () => {
  const short = categoryPlan(input({ hours: 5 }));
  const long = categoryPlan(input({ hours: 8 }));
  assert.ok(share(long, 'spirits') < share(short, 'spirits'));
  assert.ok(share(long, 'beer') > share(short, 'beer'));
  assert.deepEqual(groupMix(12, 'mixed'), groupMix(9, 'mixed'));
  assert.ok(mixReasons(8, 'lively', 135, 60).some(r => r.includes('8-hour')));
  assert.ok(mixReasons(4, 'mixed', 135, 60)[0].startsWith('81 of 135 adults'));
});

test('an applied mix overrides the automatic split without changing the pool', () => {
  const mix = { wine: 20, beer: 70, spirits: 10, cocktails: 10 };
  const auto = categoryPlan(input());
  const applied = categoryPlan(input({ mixShares: mix }));
  assert.ok(Math.abs(pool(applied) - pool(auto)) < 1e-6);
  assert.ok(Math.abs(share(applied, 'beer') - 0.7) < 0.01);
  assert.equal(sanitizeMix({ wine: 'x' }), undefined);
  assert.deepEqual(sanitizeMix(mix), mix);
  const base = { ...initialWizardState, occasion: 'weddings', guests: '100', hours: '4', categories: ['beer'] };
  assert.notEqual(planningInputKey(base), planningInputKey({ ...base, mixShares: mix }), 'a new mix resets stepper/brand overrides');
});

test('shiftMix moves weight to the cheapest group, keeps the total and 40% of each other group', () => {
  const groups = ['wine', 'beer', 'spirits'];
  const shifted = shiftMix(BASE_MIX, groups, 'beer', 1);
  const sum = m => groups.reduce((s, g) => s + m[g], 0);
  assert.ok(Math.abs(sum(shifted) - sum(BASE_MIX)) < 0.05);
  assert.equal(shifted.wine, 20); assert.equal(shifted.spirits, 8); assert.equal(shifted.beer, 72);
  assert.deepEqual(mixPercent(shifted, groups).map(x => x.pct), [20, 72, 8]);
  assert.deepEqual(shiftMix(BASE_MIX, groups, 'beer', 0), BASE_MIX);
  assert.equal(mixPercent({ wine: 50, beer: 30, spirits: 0, cocktails: 0 }, ['wine', 'beer']).reduce((s, x) => s + x.pct, 0), 100, 'never 101%');
});

const o = (key, id, price, volumeMl) => ({ key, id, name: id, volumeMl, price, stock: 100000 });
const sample = [
  o('red-wine', 'r1', 9000, 750), o('red-wine', 'r2', 10000, 750), o('red-wine', 'r3', 11000, 750),
  o('beer', 'b1', 700, 600), o('beer', 'b2', 800, 600), o('beer', 'b3', 900, 600),
  o('gin', 'g1', 20000, 750), o('gin', 'g2', 22000, 750), o('gin', 'g3', 25000, 750),
  o('water', 'w1', 300, 500),
];
const state = { ...initialWizardState, occasion: 'weddings', guests: '150', children: '0', hours: '5', alcoholPct: 70, categories: ['red-wine', 'beer', 'gin', 'water'], buildMode: 'suggestions' };
const estimate = s => planEstimate(s, livePlanLines(s), sample).cost;

test('budget mix: same drinks, share moved to the cheapest group, just within the cap', () => {
  assert.deepEqual(selectedMixGroups(state), ['wine', 'beer', 'spirits']);
  const costs = servingCosts(state, sample);
  assert.ok(costs.beer < costs.wine && costs.beer < costs.spirits, "beer is the cheapest serving");
  const full = estimate(state);
  const floor = estimate(withMix(state, shiftMix(groupMix(5, 'mixed'), ['wine', 'beer', 'spirits'], 'beer', 1)));
  const cap = Math.round((full + floor) / 2);
  const result = budgetMix(state, sample, cap);
  assert.equal(result.cheapest, 'beer');
  assert.equal(result.fits, true);
  assert.ok(result.cost <= cap && result.cost > cap * 0.95, `${result.cost} close under ${cap}`);
  const before = categoryPlan(input({ hours: 5, categories: state.categories }));
  const after = categoryPlan(input({ hours: 5, categories: state.categories, mixShares: result.shares }));
  assert.ok(Math.abs(pool(after) - pool(before)) < 1e-6, 'drinks per guest unchanged');
  assert.equal(budgetMix(state, sample, full + 1), null, 'already within budget → nothing to offer');
  const cheapGin = sample.map(x => x.key === 'gin' ? { ...x, price: 500 } : x);
  assert.equal(budgetMix(state, cheapGin, cap).cheapest, 'beer', 'spirits never gain share, even when cheapest per pour');
  const beerGin = { ...state, categories: ['beer', 'gin', 'water'] };
  const dearBeer = sample.map(x => x.key === 'beer' ? { ...x, price: 9000 } : x);
  assert.equal(budgetMix(beerGin, dearBeer, 1000), null, 'never offers a "balance" that costs more');
  const appliedState = { ...state, mixShares: result.shares };
  assert.deepEqual(budgetMix(appliedState, sample, cap).shares, result.shares, 'always computed from the automatic mix — never stacked');
  const tooLow = budgetMix(state, sample, Math.round(floor / 2));
  assert.equal(tooLow.fits, false, 'honest: the mix alone cannot reach it');
});
