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


const { suggestedExtras, withSuggestedExtras, WIZARD_EXTRAS_DETAILS } = load('wizardExtras.ts');
const { EMPTY_EXTRAS } = load('wizardState.ts');

test('every add-on has a plain-words detail', () => {
  assert.deepEqual(Object.keys(WIZARD_EXTRAS_DETAILS).sort(), Object.keys(EMPTY_EXTRAS).sort());
});

test('the plan suggests ice, glasses and servers with the reason', () => {
  const lines = [{ key: 'beer', bottles: 300 }, { key: 'red-wine', bottles: 40 }, { key: 'water', bottles: 200 }];
  const out = suggestedExtras({ occasion: 'weddings', guests: '200', children: '20', categories: ['beer', 'red-wine', 'water'], hours: '5' }, lines);
  assert.deepEqual(out.map(entry => entry.key), ['ice', 'cooling', 'glassware', 'staff']);
  assert.match(out[0].reason, /About 199 litres to chill — 130kg \(26 bags\)/, '300×330ml + 200×500ml = 199L; ×0.5kg ×1.3 (5h) = 130kg → 26 × 5kg');
  assert.match(out[3].reason, /10 servers \(one per 20 guests\)/, '200 ÷ 20 → 10');
});

test('ice counts chilled litres, the heat top-up and drinks over ice', () => {
  const { iceNeed } = load('wizardExtras.ts');
  assert.deepEqual(iceNeed([{ key: 'beer', bottles: 100 }], 2), { kg: 17, bags: 4, cost: 9200, litres: 33, drinksOverIce: 0 }, '33L × 0.5 = 16.5 → 17kg → 4 × 5kg bags at ₦2,300');
  assert.equal(iceNeed([{ key: 'beer', bottles: 100 }], 12).kg, 25, 'top-up capped at +50%');
  const whisky = iceNeed([{ key: 'whisky', bottles: 4 }], 2);
  assert.equal(whisky.litres, 0, 'whisky is not chilled');
  assert.ok(whisky.drinksOverIce > 0 && whisky.kg > 0, 'but its drinks go over ice');
  assert.deepEqual(iceNeed([], 5), { kg: 0, bags: 0, cost: 0, litres: 0, drinksOverIce: 0 });
});

test('servers: one per 20 guests at ₦20,000, the customer can set their own number, long events ×1.5', () => {
  const { staffNeed } = load('wizardExtras.ts');
  assert.deepEqual(staffNeed(200, 5), { servers: 10, recommended: 10, cost: 200000, long: false });
  assert.deepEqual(staffNeed(200, 5, 6), { servers: 6, recommended: 10, cost: 120000, long: false }, 'customer chose 6');
  assert.equal(staffNeed(200, 8).cost, 300000);
  assert.deepEqual(staffNeed(10, 4), { servers: 1, recommended: 1, cost: 20000, long: false });
  assert.equal(staffNeed(0, 4).cost, 0);
});

test('cooling service: one 6ft × 3ft cooler per 600 litres at ₦50,000', () => {
  const { coolingNeed } = load('wizardExtras.ts');
  assert.deepEqual(coolingNeed([{ key: 'beer', bottles: 300 }, { key: 'water', bottles: 200 }]), { coolers: 1, cost: 50000, litres: 199 }, 'from ₦50,000');
  assert.equal(coolingNeed([{ key: 'water', bottles: 1400 }]).cost, 100000, '700L → 2 coolers × ₦50,000');
  assert.deepEqual(coolingNeed([{ key: 'whisky', bottles: 10 }]), { coolers: 0, cost: 0, litres: 0 }, 'nothing to chill');
});

test('small, drinks-only or gifting plans suggest only what fits', () => {
  assert.deepEqual(suggestedExtras({ occasion: 'house-parties', guests: '20', children: '0', categories: ['whisky'] }, [{ key: 'whisky', bottles: 3 }]).map(e => e.key), ['glassware'], 'no chilled drinks, under 80 guests');
  assert.deepEqual(suggestedExtras({ occasion: 'weddings', guests: '', children: '0', categories: ['beer'] }), [], 'no guests yet');
  assert.deepEqual(suggestedExtras({ occasion: 'gifting', guests: '30', children: '0', categories: ['champagne'] }).map(e => e.key), ['packaging']);
});

test('adding suggestions only turns add-ons on', () => {
  const next = withSuggestedExtras({ ...EMPTY_EXTRAS, snacks: true }, [{ key: 'ice', reason: '' }]);
  assert.equal(next.ice, true);
  assert.equal(next.snacks, true, 'existing choices kept');
});

test('delivery is suggested for Abuja; stocked add-ons link to the shop', () => {
  const { WIZARD_EXTRAS_SHOP } = load('wizardExtras.ts');
  assert.ok(suggestedExtras({ occasion: 'weddings', guests: '50', children: '0', categories: ['beer'], city: 'Abuja' }).some(e => e.key === 'delivery'));
  assert.ok(!suggestedExtras({ occasion: 'weddings', guests: '50', children: '0', categories: ['beer'], city: 'Lagos' }).some(e => e.key === 'delivery'));
  assert.equal(WIZARD_EXTRAS_SHOP.decanters, '/shop?category=decanters-carafes');
  assert.deepEqual(Object.keys(EMPTY_EXTRAS).sort(), ['cocktails', 'cooling', 'decanters', 'delivery', 'glassware', 'ice', 'packaging', 'snacks', 'staff'], 'setup, furniture and entertainment are gone');
});

test('a saved plan with the removed add-ons restores without them', () => {
  const { readWizardState, initialWizardState } = load('wizardState.ts');
  const store = { getItem: () => JSON.stringify({ ...initialWizardState, occasion: 'weddings', city: 'Abuja', step: 'extras', extras: { ice: true, furniture: true, entertainment: true } }) };
  const prior = global.window;
  global.window = { sessionStorage: store };
  let restored;
  try { restored = readWizardState(); } finally { global.window = prior; }
  assert.equal(restored.extras.ice, true);
  assert.equal('furniture' in restored.extras, false);
});

test('priced add-ons: cocktails per guest, ice from the plan, servers from guests — only when chosen', () => {
  const { extrasCost } = load('wizardExtras.ts');
  const base = { occasion: 'weddings', guests: '200', children: '20', hours: '5', extras: { ...EMPTY_EXTRAS, cocktails: true } };
  assert.deepEqual(extrasCost(base), { total: 1000000, lines: [{ key: 'cocktails', detail: '₦5,000 × 200 guests', total: 1000000 }] });
  const all = extrasCost({ ...base, extras: { ...EMPTY_EXTRAS, cocktails: true, ice: true, staff: true } }, [{ key: 'beer', bottles: 300 }, { key: 'water', bottles: 200 }]);
  assert.deepEqual(all.lines.map(l => [l.key, l.total]), [['cocktails', 1000000], ['ice', 26 * 2300], ['staff', 200000]]);
  assert.equal(all.total, 1000000 + 59800 + 200000);
  assert.equal(extrasCost({ ...base, extras: EMPTY_EXTRAS }).total, 0);
  assert.equal(extrasCost({ ...base, occasion: 'gifting' }).total, 0);
});

test('cocktails cater for the customer\'s number of guests; picked shop items add their price', () => {
  const { extrasCost } = load('wizardExtras.ts');
  const base = { occasion: 'weddings', guests: '200', hours: '5', extras: { ...EMPTY_EXTRAS, cocktails: true }, cocktailGuests: 120 };
  assert.deepEqual(extrasCost(base).lines, [{ key: 'cocktails', detail: '₦5,000 × 120 guests', total: 600000 }]);
  const picked = { ...base, extras: { ...EMPTY_EXTRAS, glassware: true, snacks: false }, extraProducts: { glassware: [{ id: 'g', slug: 'g', name: 'Flutes', price: 12000, quantity: 3 }], snacks: [{ id: 's', slug: 's', name: 'Fudge', price: 4000, quantity: 2 }] } };
  assert.deepEqual(extrasCost(picked).lines, [{ key: 'glassware', detail: '3 items', total: 36000 }], 'unticked snacks do not count');
});
