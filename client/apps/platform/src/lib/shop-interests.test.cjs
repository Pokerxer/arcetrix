const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const ts = require('typescript');

function load(name, imports = {}) {
  const source = readFileSync(`${__dirname}/${name}.ts`, 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  const module = { exports: {} };
  new Function('exports', 'require', 'module', outputText)(module.exports, id => imports[id], module);
  return module.exports;
}

test('stores only taxonomy from explicit searches and views and clears it on opt-out', () => {
  const data = new Map();
  global.window = new EventTarget();
  global.localStorage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
  try {
    const consent = load('consent');
    const shop = load('shop-interests', { './consent': consent });
    const product = { category: { slug: 'whisky' }, subCategory: { slug: 'scotch-whisky' }, type: 'spirit', subType: 'Single Malt', brand: { slug: 'macallan' } };
    const settings = { essential: true, preference: true, analytics: false, marketing: false, ts: Date.now() };
    shop.recordShopSearch('customer private text', [product]);
    assert.equal(shop.readShopInterestSnapshot(), '[]');
    consent.writeConsent(settings);
    shop.recordShopSearch('customer private text', [product]);
    assert.deepEqual(JSON.parse(shop.readShopInterestSnapshot()), ['subcategory:scotch-whisky', 'category:whisky', 'subtype:single_malt', 'type:spirit', 'brand:macallan'].map(key => [key, 8]));
    assert.equal([...data.values()].some(value => value.includes('customer private text')), false);
    shop.recordShopProductView({ type: 'beer' });
    shop.clearShopSearchInterests();
    assert.deepEqual(JSON.parse(shop.readShopInterestSnapshot()), [['type:beer', 12]]);
    consent.writeConsent({ ...settings, preference: false });
    assert.equal(shop.readShopInterestSnapshot(), '[]');
    assert.equal(data.has(consent.SHOP_INTERESTS_STORAGE_KEY), false);
  } finally {
    delete global.window;
    delete global.localStorage;
  }
});

test('recent repeated activity raises related interests while old and duplicate signals lose influence', t => {
  const data = new Map();
  t.mock.method(Date, 'now', () => 40 * 86400000);
  global.window = new EventTarget();
  global.localStorage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
  t.after(() => { delete global.window; delete global.localStorage; });
  const consent = load('consent');
  const shop = load('shop-interests', { './consent': consent });
  consent.writeConsent({ essential: true, preference: true, analytics: false, marketing: false, ts: Date.now() });
  const entries = [
    { source: 'search', keys: ['category:wine', 'category:wine'], timestamp: Date.now() },
    { source: 'view', keys: ['category:whisky', 'brand:macallan'], timestamp: Date.now() - 86400000 },
    { source: 'view', keys: ['category:whisky', 'brand:ardbeg'], timestamp: Date.now() - 86400000 },
    { source: 'view', keys: ['category:gin'], timestamp: Date.now() - 20 * 86400000 },
    { source: 'view', keys: ['category:rum'], timestamp: Date.now() - 31 * 86400000 },
  ];
  data.set(consent.SHOP_INTERESTS_STORAGE_KEY, JSON.stringify(entries));
  const scores = new Map(JSON.parse(shop.readShopInterestSnapshot()));
  assert.equal(scores.get('category:whisky'), 24);
  assert.equal(scores.get('category:wine'), 8);
  assert.equal(scores.get('category:gin'), 3);
  assert.equal(scores.has('category:rum'), false);
});
