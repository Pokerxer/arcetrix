const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module');
const ts = require('typescript');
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
      { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, target: ts.ScriptTarget.ES2022 } }).outputText, file);
    return m.exports;
  }
  return read(filename);
}

const { eventReducer, initialEventState, validateEventStage, hasEventProgress, readEventState, writeEventState, clearEventState, saveEventPlan, readSavedPlans, deleteSavedPlan } = load('lib/eventPlannerState.ts');

test('stage gates validate info, guests and requirements', () => {
  let state = initialEventState;
  // the info gate now owns the guest count too
  assert.deepEqual(Object.keys(validateEventStage(state, '2026-11-29')), ['eventType', 'city', 'guests']);
  state = eventReducer(state, { type: 'patch', value: { eventType: 'weddings', city: 'Abuja', guests: '300', budget: '1500000' } });
  assert.deepEqual(validateEventStage(state, '2026-11-29'), {});
  const guests = eventReducer(state, { type: 'patch', value: { children: '400', hours: '13', step: 'guests' } });
  const errors = validateEventStage(guests, '2026-11-29');
  assert.equal(errors.children, 'Children cannot exceed the total guest count.');
  assert.equal(errors.hours, 'Enter an event length between 1 and 12 hours.');
  const fixed = eventReducer(guests, { type: 'patch', value: { children: '30', hours: '6' } });
  assert.deepEqual(validateEventStage(fixed, '2026-11-29'), {});
  assert.equal(eventReducer(fixed, { type: 'next', today: '2026-11-29' }).step, 'requirements');
  // budget is a plain naira number, never a computed figure
  assert.equal(validateEventStage({ ...state, budget: '1.5m', step: 'info' }, '2026-11-29').budget, 'Enter your budget in naira as a plain number.');
});

test('empty categories are the default; any pick or detail counts as progress', () => {
  assert.equal(hasEventProgress(initialEventState), false);
  assert.equal(hasEventProgress({ ...initialEventState, eventType: 'weddings' }), true);
  assert.equal(hasEventProgress({ ...initialEventState, categories: ['beer'] }), true);
  assert.equal(hasEventProgress({ ...initialEventState, services: { ...initialEventState.services, ice: true } }), true);
});

test('session plan resumable; saved plans persist multiple named events', () => {
  const store = new Map();
  global.window = { sessionStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) }, localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) } };
  assert.equal(readEventState(), null);
  writeEventState({ ...initialEventState, eventType: 'weddings', city: 'Abuja' });
  assert.equal(readEventState().eventType, 'weddings');
  clearEventState();
  assert.equal(readEventState(), null);
  // saved plans: capped list, load and delete
  writeEventState({ ...initialEventState, eventType: 'weddings', city: 'Abuja' });
  let plans = saveEventPlan(readEventState());
  assert.equal(plans.length, 1);
  assert.match(plans[0].state.name, /weddings plan/i);
  writeEventState({ ...initialEventState, eventType: 'corporate', city: 'Lagos' });
  plans = saveEventPlan(readEventState());
  assert.equal(plans.length, 2);
  assert.equal(readSavedPlans().length, 2);
  plans = deleteSavedPlan(plans[0].id);
  assert.equal(plans.length, 1);
  delete global.window;
});
