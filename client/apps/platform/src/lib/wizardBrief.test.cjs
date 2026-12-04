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

const { wizardDraftPatch, wizardNotes, WIZARD_EXTRAS_LABELS } = load('wizardBrief.ts');
const { initialWizardState } = load('wizardState.ts');

test('composes notes with adults/children, hours, pace, budget range, extras and brands', () => {
  const state = { ...initialWizardState, categories: ['red-wine', 'gin'], guests: '60', children: '12', hours: '5', pace: 'lively', menPct: 60,
    venue: 'ICC Abuja',
    budgetRange: '₦1,000,000 – ₦2,000,000',
    extras: { ice: true, glassware: false, packaging: true, staff: true, decanters: true, snacks: false, delivery: false, cocktails: true, cooling: false }, servers: 4, cocktailGuests: 50,
    extraProducts: { decanters: [{ id: 'd', slug: 'd', name: 'Riedel Decanter', size: '1L', price: 90000, quantity: 2 }] },
    preferredBrands: 'Hennessy, Moët', avoidBrands: 'None', notes: 'Two toast moments.' };
  const notes = wizardNotes(state);
  assert.ok(notes.startsWith('Two toast moments.'));
  assert.ok(notes.includes('Guests: 60 (48 adults, 12 children)'));
  assert.ok(notes.includes('Event length: 5 hours (lively pace)'));
  assert.ok(notes.includes('Venue: ICC Abuja'));
  assert.ok(notes.includes('Budget range: ₦1,000,000 – ₦2,000,000'));
  assert.ok(notes.includes('Selected categories: Red wine, Gin'));
  assert.ok(notes.includes('Add-ons to discuss: Ice cubes, Gift packaging, Servers (4), Cocktails & mocktails (50 guests), Decanters & carafes'));
  assert.ok(notes.includes('Decanters & carafes: Riedel Decanter (1L) × 2'));
  assert.ok(!notes.includes('90000') && !notes.includes('90,000'), 'no prices in the brief');
  assert.ok(notes.includes('Preferred brands: Hennessy, Moët'));
  assert.ok(notes.includes('Please avoid: None'));
  assert.ok(notes.length <= 500);
  // no children → no parenthetical
  const noChildren = wizardNotes({ ...state, children: '0', budgetRange: '' });
  assert.ok(noChildren.includes('Guests: 60'));
  assert.ok(!noChildren.includes('children'));
  assert.ok(!noChildren.includes('Budget range'));
  // gender mix and drink preference reach the team as stated facts
  assert.ok(noChildren.includes('Adult gender mix: 60% men / 40% women'));
  assert.ok(noChildren.includes('Drink preference: about 60% of adults likely to drink alcohol'));
  // sliders clamp to 0–100
  const clamped = wizardNotes({ ...state, menPct: 140, alcoholPct: -5 });
  assert.ok(clamped.includes('Adult gender mix: 100% men / 0% women'));
  assert.ok(clamped.includes('Drink preference: about 0% of adults likely to drink alcohol'));
  // a full standing catalog adds no categories line — the payload groups already cover it
  const full = wizardNotes({ ...state, categories: initialWizardState.categories, preferredBrands: '', avoidBrands: '' });
  assert.ok(!full.includes('Selected categories'));
  assert.ok(full.length <= 500);
  // nothing entered → empty note
  assert.equal(wizardNotes(initialWizardState), '');
  // labels exposed for the chips
  assert.equal(WIZARD_EXTRAS_LABELS.packaging, 'Gift packaging');
});

test('composed additions truncate at 500 while user notes stay first', () => {
  const state = { ...initialWizardState, occasion: 'weddings', guests: '60', hours: '4', notes: 'x'.repeat(480) };
  const notes = wizardNotes(state);
  assert.equal(notes.length, 500);
  assert.ok(notes.startsWith('x'.repeat(480)));
});

test('draft patch: guests omitted for gifting, folded into notes', () => {
  const state = { ...initialWizardState, occasion: 'gifting', city: 'Lagos', guests: '12', date: '2026-12-20', budgetRange: '₦250,000 – ₦500,000' };
  const patch = wizardDraftPatch(state);
  assert.equal(patch.fields.guests, '');
  assert.ok(patch.fields.notes.includes('Recipients: 12'));
  assert.ok(patch.fields.notes.includes('Budget range: ₦250,000 – ₦500,000'));
  assert.equal(patch.fields.channel, 'email');
  assert.equal(patch.occasion, 'gifting');
  // categories start unselected → no preferences key yet
  assert.equal(patch.preferences, undefined);
  assert.equal(patch.items, undefined); // no bottles chosen → key omitted
});

test('fine categories spell out in notes and map to generic groups in the payload', () => {
  const state = { ...initialWizardState, occasion: 'weddings', city: 'Abuja', guests: '60', categories: ['red-wine', 'white-wine', 'gin', 'tequila'] };
  const patch = wizardDraftPatch(state);
  // payload keeps the five-id staff contract
  assert.deepEqual(patch.preferences, ['wine', 'spirits']);
  // the fine names reach the team through the notes
  assert.ok(patch.fields.notes.includes('Selected categories: Red wine, White wine, Gin, Tequila'));
});

test('suggestion-derived requirements re-sync with the fresh math; manual lines stay', () => {
  const { syncSuggestedItems } = load('wizardBrief.ts');
  const items = [
    { id: 'auto-1', name: 'Red wine', size: '', unit: 'bottles', quantity: '12', fromSuggestions: true },
    { id: 'auto-2', name: 'Gin', size: '', unit: 'bottles', quantity: '2', fromSuggestions: true },
    { id: 'bottle-1', name: 'Hennessy', size: '', unit: 'bottles', quantity: '6' },
  ];
  const synced = syncSuggestedItems(items, { 'red-wine': 18, 'beer': 240 });
  // auto line takes the fresh quantity; deselected drinks drop out; manual line untouched
  assert.deepEqual(synced.map(item => [item.name, item.quantity]), [['Red wine', '18'], ['Hennessy', '6']]);
  // no auto lines → the list passes through untouched
  const manual = [{ id: 'bottle-1', name: 'Hennessy', size: '', unit: 'bottles', quantity: '6' }];
  assert.equal(syncSuggestedItems(manual, { 'red-wine': 18 }), manual);
});

test('draft patch keeps guests for non-gifting occasions and skips empty collections', () => {
  const state = { ...initialWizardState, occasion: 'weddings', city: 'Abuja', guests: '300' };
  const patch = wizardDraftPatch(state);
  assert.equal(patch.fields.guests, '300');
  assert.equal(patch.preferences, undefined); // categories start unselected
  assert.equal(patch.items, undefined);
});
