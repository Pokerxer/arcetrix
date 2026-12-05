const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module');
const ts = require('typescript'), React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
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
      { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText, file);
    return m.exports;
  }
  return read(filename);
}



// Gifting math: counted per recipient group, not poured per guest-hour.
const g = load('lib/giftingPlan.ts');
const { livePlanLines, liveWizardState } = load('lib/wizardLivePlan.ts');
const { initialWizardState, validateStep, wizardReducer } = load('lib/wizardState.ts');
const group = (id, recipients, format = 'single', alcoholFree = false, budget = 0) => ({ id, label: id, recipients, budget, format, alcoholFree });
const total = lines => lines.reduce((sum, line) => sum + line.bottles, 0);
const byKey = lines => Object.fromEntries(lines.map(line => [line.key, line.bottles]));

test('formats: single = 1 bottle, pair = bottle + alcohol-free, hamper = 2 bottles + 1 alcohol-free', () => {
  const cats = ['red-wine', 'juice'];
  assert.deepEqual(byKey(g.giftingLines([group('a', 10)], cats)), { 'red-wine': 10 });
  assert.deepEqual(byKey(g.giftingLines([group('a', 10, 'pair')], cats)), { 'red-wine': 10, juice: 10 });
  assert.deepEqual(byKey(g.giftingLines([group('a', 10, 'hamper')], cats)), { 'red-wine': 20, juice: 10 });
});

test('alcohol-free groups take only alcohol-free choices; without any, alcoholic formats stay whole', () => {
  assert.deepEqual(byKey(g.giftingLines([group('a', 4, 'hamper', true)], ['whisky', 'juice'])), { juice: 12 });
  assert.deepEqual(byKey(g.giftingLines([group('a', 4, 'pair')], ['whisky'])), { whisky: 8 });
  assert.equal(g.unfilledGiftGroups([group('a', 4, 'single', true)], ['whisky']).length, 1);
  assert.equal(g.unfilledGiftGroups([group('a', 4, 'single', true)], ['whisky', 'juice']).length, 0);
});

test('items share across chosen categories exactly (largest remainder, catalogue order); water is never a gift', () => {
  const lines = g.giftingLines([group('a', 3, 'hamper'), group('b', 20, 'pair'), group('c', 5, 'single', true)], ['whisky', 'champagne', 'red-wine', 'juice', 'water']);
  assert.equal(total(lines), 3 * 3 + 20 * 2 + 5);
  assert.deepEqual(byKey(lines), { champagne: 9, 'red-wine': 9, whisky: 8, juice: 28 });
  assert(!('water' in byKey(lines)));
});

test('budget total = recipients × budget for groups that set one; sanitize drops junk', () => {
  assert.equal(g.giftBudgetTotal([group('a', 3, 'single', false, 50000), group('b', 20, 'pair', false, 20000), group('c', 5)]), 550000);
  assert.equal(g.giftBudgetTotal([group('a', 3)]), null);
  assert.deepEqual(g.sanitizeGiftGroups([{ recipients: -4, format: 'crate', budget: 1.5 }, null, 'x']), [{ id: 'g1', label: '', recipients: 0, budget: 0, format: 'single', alcoholFree: false }]);
});

test('the planner uses gift groups for gifting: lines, live state and the recipient gate', () => {
  const state = { ...initialWizardState, occasion: 'gifting', guests: '23', categories: ['red-wine', 'juice'], step: 'guests',
    giftGroups: [group('a', 3, 'hamper'), group('b', 20, 'pair')] };
  assert.deepEqual(byKey(livePlanLines(state)), { 'red-wine': 26, juice: 23 });
  assert.deepEqual(liveWizardState(state).suggested, { 'red-wine': 26, juice: 23 });
  assert.equal(validateStep({ ...state, guests: '0' }, '2026-12-04').guests, 'Add at least one recipient to a group.');
  assert.deepEqual(validateStep(state, '2026-12-04'), {});
  // Other occasions are untouched by gift groups.
  const wedding = { ...state, occasion: 'weddings', guests: '60', children: '6', hours: '4' };
  assert.deepEqual(byKey(livePlanLines(wedding)), byKey(livePlanLines({ ...wedding, giftGroups: [] })));
});

test('one person: mode inference, one bottle per single gift, event-step gate', () => {
  assert.equal(g.giftModeOf(undefined, '1'), 'one');
  assert.equal(g.giftModeOf(undefined, '12'), 'group');
  assert.equal(g.giftModeOf('group', '1'), 'group'); // an explicit choice wins
  assert.deepEqual(byKey(g.giftingLines([group('a', 1)], ['whisky'])), { whisky: 1 });
  assert.deepEqual(byKey(g.giftingLines([group('a', 1, 'hamper')], ['champagne', 'whisky', 'juice'])), { champagne: 1, whisky: 1, juice: 1 });
  const event = { ...initialWizardState, occasion: 'gifting', city: 'Abuja', date: '2026-12-20', step: 'event' };
  assert.equal(validateStep({ ...event, guests: '' }, '2026-12-04').guests, 'Choose one person, or enter how many people you are buying for.');
  assert.equal(validateStep({ ...event, guests: '1', giftMode: 'one' }, '2026-12-04').guests, undefined);
});
