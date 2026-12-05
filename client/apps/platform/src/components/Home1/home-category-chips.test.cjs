const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const { renderToStaticMarkup } = require('react-dom/server');

function load(file) {
  const fixture = new Module(file, module);
  fixture.paths = module.paths;
  fixture.require = request => {
    if (request.startsWith('@/')) {
      return load(path.join(__dirname, '../..', `${request.slice(2)}.ts`));
    }
    return require(request);
  };
  fixture._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText, file);
  return fixture.exports;
}

const { default: HomeCategoryChips } = load(path.join(__dirname, 'HomeCategoryChips.tsx'));

function mockCatalog(t, fetch) {
  const previous = process.env.NEXT_PUBLIC_API_URL;
  process.env.NEXT_PUBLIC_API_URL = 'https://catalog.test';
  t.after(() => {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_API_URL;
    else process.env.NEXT_PUBLIC_API_URL = previous;
  });
  t.mock.method(globalThis, 'fetch', fetch);
}

test('homepage category shortcuts lead to the catalog categories in shopping order', async t => {
  mockCatalog(t, async () => Response.json({
    data: { categories: [
      { slug: 'whiskey', name: 'Whiskey' },
      { slug: 'wine', name: 'Wine' },
      { slug: 'champagne', name: 'Champagne' },
      { slug: 'soft-drinks', name: 'Soft Drinks' },
    ] },
  }));
  const html = renderToStaticMarkup(await HomeCategoryChips());
  assert.match(html, /<nav aria-label="Shop drinks by category"/);
  assert.deepEqual(Array.from(html.matchAll(/href="([^"]+)"/g), match => match[1]), [
    '/categories/whiskey', '/categories/wine', '/categories/champagne', '/categories/soft-drinks',
  ]);
});

test('all four category shortcuts survive a failed catalog request', async t => {
  mockCatalog(t, async () => { throw new Error('Catalog unavailable'); });
  const html = renderToStaticMarkup(await HomeCategoryChips());
  assert.deepEqual(Array.from(html.matchAll(/href="([^"]+)"/g), match => match[1]), [
    '/shop?category=whisky', '/shop?category=wine', '/shop?category=champagne', '/shop?category=non-alcoholic',
  ]);
});
