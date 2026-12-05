const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module');
const ts = require('typescript'), React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { JSDOM } = Module.createRequire(path.resolve(__dirname, '../../../../../admin/package.json'))('jsdom');
const sourceRoot = path.resolve(__dirname, '../../..');

function load(relative) {
  const cache = new Map();
  function read(filename) {
    if (cache.has(filename)) return cache.get(filename).exports;
    const m = new Module(filename, module); m.paths = module.paths; cache.set(filename, m);
    m.require = request => {
      if (request === '@/context/TenantContext') return { useTenant: () => ({ tenant: null }) };
      if (request === '@/components/Weddings/BottleThumbnail') return { __esModule: true, default: () => React.createElement('span', { 'data-thumbnail-fallback': true }) };
      if (request === 'next/link') return { __esModule: true, default: ({ children, ...props }) => React.createElement('a', props, children) };
      if (/\.module\.css$/.test(request)) return {}; // CSS modules: class-name maps are not needed in tests
      if (request.startsWith('@/') || request.startsWith('.')) {
        const base = request.startsWith('@/') ? path.join(sourceRoot, request.slice(2)) : path.resolve(path.dirname(filename), request);
        return read([base, base + '.ts', base + '.tsx'].find(file => fs.existsSync(file) && fs.statSync(file).isFile()) || base);
      }
      return require(request);
    };
    m._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true, target: ts.ScriptTarget.ES2022 } }).outputText, filename);
    return m.exports;
  }
  return read(path.join(sourceRoot, relative));
}

const NON_ALCOHOL_RECIPIENTS = ['unknown', 'may-not-drink', 'health', 'religious'];
const BUDGETS = ['modest', 'classic', 'premium'];
const PRICE_ATOM = /₦|\bnaira\b|\bpricing\b|\bprice\b/i;

function eachRecipientBudget(run) {
  for (const recipient of NON_ALCOHOL_RECIPIENTS.concat(['enjoys-alcohol'])) {
    for (const budget of BUDGETS) run(recipient, budget);
  }
}

test('gifting subpage docs are complete and have unique slugs', () => {
  const subs = load('lib/occasions/gifting.ts').giftingSubpages;
  assert.equal(subs.length, 2);
  assert.equal(new Set(subs.map(sub => sub.slug)).size, subs.length);
  for (const sub of subs) {
    for (const field of ['title', 'heading', 'description', 'intro']) assert.equal(typeof sub[field], 'string');
    assert(sub.slug.length > 0 && sub.title.length > 0);
    assert(sub.title.includes('Nigeria'), `${sub.slug} title lacks Nigeria phrasing`);
    assert(sub.sections.length >= 1 && sub.sections.length <= 3);
    for (const section of sub.sections) assert(section.heading && section.text.length > 40, section.heading);
    assert(Array.isArray(sub.checklist) && sub.checklist.length >= 3);
    assert(sub.shelves.length >= 3 && sub.shelves.length <= 4);
    for (const shelf of sub.shelves) assert(shelf.href.startsWith('/') && shelf.label.length > 0);
  }
  assert(subs.some(sub => sub.slug === 'hampers'));
  assert(subs.some(sub => sub.slug === 'corporate-gifts'));
});
