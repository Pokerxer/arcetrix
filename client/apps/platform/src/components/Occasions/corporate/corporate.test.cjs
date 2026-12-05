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

const loadCorporatePage = () => load('lib/commercialPages.ts').occasionPages.find(page => page.slug === 'corporate');

test('corporate subpage docs are complete, Nigeria-phrased and uniquely slugged', () => {
  const docs = load('lib/occasions/corporate.ts').corporateSubpages;
  assert.ok(Array.isArray(docs) && docs.length >= 2);
  const slugs = docs.map(doc => doc.slug);
  assert.equal(new Set(slugs).size, slugs.length, 'subpage slugs must be unique');
  assert.deepEqual([...slugs].sort(), ['client-gifts', 'end-of-year-events']);
  for (const doc of docs) {
    for (const field of ['title', 'heading', 'description', 'intro']) assert.ok(String(doc[field]).length >= 20, `${doc.slug} ${field} too short`);
    assert.ok(doc.title.includes('in Nigeria'), `${doc.slug} title must use Nigeria search phrasing`);
    assert.ok(doc.description.includes('Nigeria'));
    assert.ok(doc.sections.length >= 2 && doc.sections.length <= 3, `${doc.slug} sections count`);
    for (const section of doc.sections) {
      assert.ok(section.heading && section.text, `${doc.slug} section completeness`);
    assert.ok(JSON.stringify(doc.sections).match(/confirm/i), `${doc.slug} copy should keep the confirm-before-ordering tone`);
    }
    assert.ok(Array.isArray(doc.checklist) && doc.checklist.length >= 3, `${doc.slug} checklist`);
    assert.ok(doc.shelves.length >= 3 && doc.shelves.length <= 4, `${doc.slug} shelf link count`);
    for (const shelf of doc.shelves) {
      assert.ok(shelf.href.startsWith('/') && shelf.label, `${doc.slug} shelf link shape`);
      if (shelf.href.startsWith('/shop?category=')) assert.match(shelf.href, /category=([a-z-]+)/);
    }
    assert.ok(JSON.stringify(doc).match(/18( or over|\+)/), `${doc.slug} must state the 18+ rule`);
  }
  // Honesty: the end-of-year doc must say an enquiry does not reserve stock or create credit.
  const events = docs.find(doc => doc.slug === 'end-of-year-events');
  assert.match(JSON.stringify(events), /does not reserve stock|does not create a credit account/);
  assert.match(JSON.stringify(events), /not guaranteed/);
});
