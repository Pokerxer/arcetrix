const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module');
const ts = require('typescript');
const sourceRoot = __dirname;

function load(relative, mocks = {}) {
  const m = new Module(relative, module); m.paths = module.paths;
  m.require = request => {
    if (request in mocks) return mocks[request];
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

const { wizardReducer, initialWizardState, validateStep, hasWizardProgress, readWizardState, writeWizardState, clearWizardState } = load('wizardState.ts');

test('next validates each gate and preserves values on back', () => {
  let state = initialWizardState;
  // the event gate now owns the guest count as well
  assert.deepEqual(Object.keys(validateStep(state, '2026-11-29')), ['occasion', 'city', 'guests']);
  state = wizardReducer(state, { type: 'patch', value: { occasion: 'weddings', city: 'Abuja', guests: '60' } });
  assert.deepEqual(validateStep(state, '2026-11-29'), {});
  advanced = wizardReducer(state, { type: 'next', today: '2026-11-29' });
  assert.equal(advanced.step, 'guests');
  // guests gate: children ≤ guests, 1..12 hours (the count itself is gated on the event step)
  const bad = wizardReducer(state, { type: 'patch', value: { guests: '0', hours: '13', step: 'guests' } });
  const errors = validateStep(bad, '2026-11-28');
  assert.equal(errors.hours, 'Enter an event length between 1 and 12 hours.');
  // children cannot exceed the total; gifting skips hours/children entirely
  const family = wizardReducer(state, { type: 'patch', value: { guests: '60', children: '70', hours: '4', step: 'guests' } });
  assert.equal(validateStep(family, '2026-11-28').children, 'Children cannot exceed the total guest count.');
  const fixed = wizardReducer(state, { type: 'patch', value: { guests: '60', children: '12', hours: '4', step: 'guests' } });
  assert.deepEqual(validateStep(fixed, '2026-11-28'), {});
  const gifting = validateStep({ ...initialWizardState, occasion: 'gifting', guests: '12', hours: '', children: '', step: 'guests' }, '2026-11-28');
  assert.deepEqual(gifting, {});
  // budget range is a stated band, never computed
  assert.ok(validateStep({ ...initialWizardState, step: 'event', occasion: 'weddings', city: 'Abuja', guests: '60', budgetRange: '₦1,000,000 – ₦2,000,000' }, '2026-11-28'));
  // past date caught through the shared brief rules
  const stale = wizardReducer(state, { type: 'patch', value: { date: '2026-01-01', step: 'event' } });
  assert.match(validateStep(stale, '2026-11-28').date || '', /future date/);
  // back keeps values
  const back = wizardReducer({ ...bad, guests: '60', hours: '4' }, { type: 'back' });
  assert.equal(back.step, 'event');
  assert.equal(back.guests, '60');
  // goTo is direct, next respects the forward order
  assert.equal(wizardReducer(state, { type: 'goTo', step: 'extras' }).step, 'extras');
  assert.equal(wizardReducer({ ...state, step: 'review' }, { type: 'next', today: '2026-11-28' }).step, 'review');
});

test('types step requires at least one chosen type', () => {
  const state = { ...initialWizardState, occasion: 'weddings', city: 'Abuja', guests: '60', hours: '4', step: 'types', types: [] };
  const errors = validateStep(state, '2026-11-28');
  assert.equal(errors.types, 'Choose at least one drink type.');
  assert.deepEqual(validateStep({ ...state, types: ['beer'] }, '2026-11-28'), {});
});

test('categories require at least one selection; build requires lines or bottles', () => {
  // The catalog starts fully selected — deselecting everything is the honest error case.
  let state = { ...initialWizardState, occasion: 'weddings', city: 'Abuja', guests: '60', hours: '4', step: 'categories', categories: [] };
  let errors = validateStep(state, '2026-11-28');
  assert.equal(errors.categories, 'Choose at least one drink category.');
  state = wizardReducer(state, { type: 'patch', value: { categories: ['beer', 'soft-drinks'] } });
  assert.deepEqual(validateStep(state, '2026-11-28'), {});
  // categories → build (the brand picker)
  const build = wizardReducer(state, { type: 'next', today: '2026-11-28' });
  assert.equal(build.step, 'build');
  // suggestions mode with zero quantity lines fails honestly
  const emptyBuild = validateStep({ ...build, suggested: {} }, '2026-11-28');
  assert.equal(emptyBuild.build, 'Add at least one drink to your list.');
  const ownMode = validateStep({ ...build, buildMode: 'own', suggested: {} }, '2026-11-28');
  assert.equal(ownMode.build, 'Add at least one bottle to your list.');
  const withQty = validateStep({ ...build, suggested: { beer: 24 } }, '2026-11-28');
  assert.deepEqual(withQty, {});
  // own mode accepts a valid bottle list, rejects an invalid quantity
  const validOwn = validateStep({ ...build, buildMode: 'own', items: [{ id: 'bottle-1', name: 'Hennessy', size: '', unit: 'bottles', quantity: '12' }] }, '2026-11-28');
  assert.deepEqual(validOwn, {});
  const invalidOwn = validateStep({ ...build, buildMode: 'own', items: [{ id: 'bottle-1', name: 'Hennessy', size: '', unit: 'bottles', quantity: '0' }] }, '2026-11-28');
  assert.equal(invalidOwn.build, 'Add at least one bottle to your list.');
});

test('extras validates notes and brand bounds', () => {
  const state = { ...initialWizardState, step: 'extras', notes: 'x'.repeat(501), preferredBrands: 'y'.repeat(121), avoidBrands: 'z'.repeat(121) };
  const errors = validateStep(state, '2026-11-28');
  assert.equal(errors.notes, 'Keep your note to 500 characters or fewer.');
  assert.equal(errors.preferredBrands, 'Keep preferred brands to 120 characters.');
  assert.equal(errors.avoidBrands, 'Keep avoided brands to 120 characters.');
  const fine = validateStep({ ...state, notes: 'ok', preferredBrands: '', avoidBrands: '' }, '2026-11-28');
  assert.deepEqual(fine, {});
});

test('reset returns the initial plan', () => {
  const state = wizardReducer({ ...initialWizardState, occasion: 'weddings', city: 'Abuja' }, { type: 'reset' });
  assert.deepEqual(state, initialWizardState);
});

test('session storage round-trips sanitized state and reports progress', () => {
  const store = new Map();
  global.window = { sessionStorage: { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value), removeItem: key => store.delete(key) } };
  assert.equal(readWizardState(), null);
  assert.equal(writeWizardState(initialWizardState), undefined); // no progress → still nothing readable
  assert.equal(readWizardState(), null);
  // legacy generic category ids upgrade to their representative fine card
  writeWizardState({ ...initialWizardState, occasion: 'weddings', city: 'Abuja', venue: 'ICC Abuja', step: 'guests', menPct: 60, alcoholPct: 45, categories: ['beer', 'spirits', 'alcohol-free'] });
  const restored = readWizardState();
  assert.equal(restored.occasion, 'weddings');
  assert.equal(restored.step, 'guests'); // the step pointer survives so the planner can resume
  assert.equal(restored.menPct, 60);
  assert.equal(restored.alcoholPct, 45);
  assert.equal(restored.venue, 'ICC Abuja');
  assert.deepEqual(restored.categories, ['beer', 'gin', 'soft-drinks']);
  // old saved plans carry no types field: types derive from their categories
  assert.deepEqual(restored.types, ['beer', 'spirits', 'non-alcoholic']);
  // explicit types round-trip; unknown ids are clamped away
  writeWizardState({ ...initialWizardState, occasion: 'weddings', city: 'Abuja', step: 'types', categories: ['beer'], types: ['beer', 'martians'] });
  const typed = readWizardState();
  assert.deepEqual(typed.types, ['beer']);
  assert.deepEqual(typed.categories, ['beer']);
  // price tiers survive; invalid values are clamped away
  writeWizardState({ ...initialWizardState, occasion: 'weddings', city: 'Abuja', step: 'types', categories: ['beer'], types: ['beer'], priceTiers: { beer: 'premium', wine: 'deluxe' } });
  const tiered = readWizardState();
  assert.deepEqual(tiered.priceTiers, { beer: 'premium' });
  assert.ok(hasWizardProgress(restored));
  assert.equal(hasWizardProgress(initialWizardState), false);
  // garbage state degrades to nothing
  store.set('drinksharbour-occasion-wizard', 'not json');
  assert.equal(readWizardState(), null);
  store.set('drinksharbour-occasion-wizard', JSON.stringify({ occasion: 'nope', city: '   ' }));
  assert.equal(readWizardState(), null);
  clearWizardState();
  assert.equal(readWizardState(), null);
  delete global.window;
});
