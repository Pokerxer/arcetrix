const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module');
const ts = require('typescript');
const sourceRoot = __dirname;

function load(relative) {
  const m = new Module(relative, module); m.paths = module.paths;
  m.require = request => {
    if (request.startsWith('@/')) {
      const alias = path.resolve(sourceRoot, '..', request.slice(2));
      const found = [alias, `${alias}.ts`, `${alias}.tsx`, path.join(alias, 'index.ts')].find(file => fs.existsSync(file) && fs.statSync(file).isFile());
      return load(path.relative(sourceRoot, found || alias).split(path.sep).join('/'));
    }
    if (request.startsWith('./') || request.startsWith('../')) {
      const base = path.resolve(path.dirname(path.join(sourceRoot, relative)), request);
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

const plan = load('occasionSubpagePlan.ts');
const { initialWizardState, wizardReducer } = load('wizardState.ts');
const { livePlanLines } = load('wizardLivePlan.ts');
const { iceNeed, coolingNeed, staffNeed } = load('wizardExtras.ts');
const { budgetCap } = load('occasionBudgetPlan.ts');

/** What /occasions holds after opening a subpage's "Open in the 7-step planner" link. */
function wizardAfterLink(href, saved = initialWizardState) {
  const search = href.slice(href.indexOf('?'), href.indexOf('#') < 0 ? undefined : href.indexOf('#'));
  return wizardReducer(saved, { type: 'patch', value: plan.wizardDeepLinkPatch(search) });
}
const numbers = lines => Object.fromEntries(lines.filter(line => line.bottles > 0).map(line => [line.key, line.bottles]));

test('weddings: the subpage number equals the wizard number for 60 guests × 4 hours', () => {
  const input = { occasion: 'weddings', guests: 60, hours: 4 };
  const sub = plan.subpagePlan(input);
  // Hand-built wizard state: what a customer gets by choosing Weddings, 60
  // guests, 4 hours and tapping all five types (preset: 90% adults, 60% drink).
  const typed = { ...initialWizardState, occasion: 'weddings', guests: '60', hours: '4', children: '6', menPct: 50, alcoholPct: 60,
    types: ['wine', 'beer', 'spirits', 'sparkling', 'non-alcoholic'],
    categories: ['red-wine', 'white-wine', 'beer', 'gin', 'whisky', 'brandy', 'champagne', 'sparkling-wine', 'water', 'soft-drinks', 'juice'] };
  assert.deepEqual(numbers(sub.lines), numbers(livePlanLines(typed)));
  assert.deepEqual(numbers(sub.lines), numbers(livePlanLines(wizardAfterLink(plan.plannerHref(input)))));
  assert.equal(sub.adults, 54); assert.equal(sub.children, 6); assert.equal(sub.alcoholPct, 60);
  // The toast is one 90ml pour per adult drinker (32.4 × 1.1 ÷ 8.33 pours a bottle).
  assert.equal(sub.unitMl.champagne, 750);
  assert.ok(sub.lines.find(line => line.key === 'water').bottles > 0, 'water is always planned');
});

test('corporate: chosen types, pace and hours carry over; subpage = wizard', () => {
  const input = { occasion: 'corporate', guests: 100, hours: 5, pace: 'lively', selection: ['wine', 'spirits'] };
  const sub = plan.subpagePlan(input);
  const wizard = wizardAfterLink(plan.plannerHref(input));
  assert.deepEqual(wizard.types, ['wine', 'spirits']);
  assert.equal(wizard.pace, 'lively'); assert.equal(wizard.hours, '5'); assert.equal(wizard.children, '0');
  assert.deepEqual(numbers(sub.lines), numbers(livePlanLines(wizard)));
  assert.deepEqual(Object.keys(numbers(sub.lines)).sort(), ['brandy', 'gin', 'red-wine', 'water', 'whisky', 'white-wine']);
});

test('house parties: drinks, ice, coolers and servers equal the wizard for 25 guests × 6 hours', () => {
  const input = { occasion: 'house-parties', guests: 25, hours: 6 };
  const sub = plan.subpagePlan(input);
  const wizard = wizardAfterLink(plan.plannerHref(input));
  const lines = livePlanLines(wizard);
  assert.deepEqual(numbers(sub.lines), numbers(lines));
  assert.deepEqual(sub.ice, iceNeed(lines, 6));
  assert.deepEqual(sub.cooling, coolingNeed(lines));
  assert.deepEqual(sub.staff, staffNeed(25, 6));
  assert.equal(sub.staff.recommended, 2);
  assert.equal(sub.alcoholPct, 75); // house-party preset
});

test('a link with numbers clears the saved plan\'s tweaks so the numbers still match', () => {
  const input = { occasion: 'weddings', guests: 80, hours: 3 };
  const saved = { ...initialWizardState, occasion: 'corporate', guests: '40', typeScales: { wine: 2 }, mixShares: { wine: 10, beer: 10, spirits: 70, cocktails: 10 }, bufferPct: 25, sparklingService: 'bar', categoryWeights: { gin: 90 } };
  assert.deepEqual(numbers(livePlanLines(wizardAfterLink(plan.plannerHref(input), saved))), numbers(plan.subpagePlan(input).lines));
});

test('deep links: occasion only stays the old link; bad values are ignored; nothing priced travels', () => {
  assert.deepEqual(plan.wizardDeepLinkPatch('?occasion=corporate'), { occasion: 'corporate' });
  assert.equal(plan.wizardDeepLinkPatch('?occasion=nope&guests=10'), null);
  assert.deepEqual(plan.wizardDeepLinkPatch('?occasion=weddings&guests=5000&hours=4'), { occasion: 'weddings' });
  const patch = plan.wizardDeepLinkPatch('?occasion=weddings&guests=10&hours=40&pace=wild&types=wine,bogus&budget=lots');
  assert.equal(patch.hours, '4'); assert.equal(patch.pace, 'mixed'); assert.deepEqual(patch.types, ['wine']); assert.equal(patch.budgetRange, undefined);
  const href = plan.plannerHref({ occasion: 'house-parties', guests: 30, hours: 5, pace: 'relaxed', selection: ['beer'] });
  assert.equal(href, '/occasions?occasion=house-parties&guests=30&hours=5&pace=relaxed&types=beer#occasion-planner');
  assert.doesNotMatch(href, /₦|price|NGN/i);
});

test('budget bands and unit labels', () => {
  assert.equal(plan.budgetRangeFor(0), '');
  assert.equal(plan.budgetRangeFor(250000), 'Under ₦250,000');
  assert.equal(plan.budgetRangeFor(250001), '₦250,000 – ₦500,000');
  assert.equal(plan.budgetRangeFor(20000000), 'Over ₦10,000,000');
  assert.equal(plan.unitLabel('red-wine', 750), '75cl bottles');
  assert.equal(plan.unitLabel('beer', 330, 1), '33cl bottle');
  assert.equal(plan.unitLabel('juice', 1000), '1L cartons');
  assert.deepEqual(plan.subpageTypes([]), ['wine', 'beer', 'spirits', 'sparkling', 'non-alcoholic']);
  assert.deepEqual(plan.subpageTypes(['alcohol-free', 'toast']), ['sparkling', 'non-alcoholic']);
});
