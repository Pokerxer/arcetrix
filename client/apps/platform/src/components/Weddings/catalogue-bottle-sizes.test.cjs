const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module');
const ts = require('typescript'), React = require('react');
const { JSDOM } = Module.createRequire(path.resolve(__dirname, '../../../../admin/package.json'))('jsdom');
const sourceRoot = path.resolve(__dirname, '../..');

function load(relative) {
  const cache = new Map();
  function read(filename) {
    if (cache.has(filename)) return cache.get(filename).exports;
    const m = new Module(filename, module); m.paths = module.paths; cache.set(filename, m);
    m.require = request => {
      if (request === 'next/link') return { __esModule: true, default: ({ children, ...props }) => React.createElement('a', props, children) };
      if (request.startsWith('@/') || request.startsWith('.')) {
        const base = request.startsWith('@/') ? path.join(sourceRoot, request.slice(2)) : path.resolve(path.dirname(filename), request);
        const file = [base, base + '.ts', base + '.tsx', path.join(base, 'index.ts'), path.join(base, 'index.tsx')].find(match => fs.existsSync(match) && fs.statSync(match).isFile());
        return read(file || base);
      }
      return require(request);
    };
    m._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true, target: ts.ScriptTarget.ES2022 } }).outputText, filename);
    return m.exports;
  }
  return read(path.join(sourceRoot, relative));
}

function mount(dom, element) {
  const previous = { window: global.window, document: global.document, IS_REACT_ACT_ENVIRONMENT: global.IS_REACT_ACT_ENVIRONMENT };
  Object.assign(global, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
  const { createRoot } = require('react-dom/client');
  const root = createRoot(document.getElementById('root'));
  return { root, cleanup: async () => { await React.act(async () => root.unmount()); dom.window.close(); Object.assign(global, previous); } };
}

const PAYLOAD = {
  success: true,
  data: { products: [{
    _id: 'wine-1', name: 'Chateau Muscat', slug: 'chateau-muscat',
    primaryImage: '/images/muscat.jpg',
    sizes: [
      { displayName: '18.75cl', pricing: { websitePrice: 2500 } },
      { displayName: '75cl', pricing: { websitePrice: 8000 } },
      { displayName: '1L', pricing: { websitePrice: 12000 } },
    ],
  }] },
};

function searchReply(url) {
  return { ok: true, json: async () => { throw new Error(`unexpected fetch ${url}`); } };
}

test('picker shows size hints, adds the preferred size, and offers the other sizes', async () => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/' });
  const env = mount(dom);
  const requests = [];
  global.fetch = url => { requests.push(String(url)); return Promise.resolve({ ok: true, json: async () => PAYLOAD }); };
  const added = [];
  const Search = load('components/Weddings/CatalogueBottleSearch.tsx').default;
  const root = env.root;
  await React.act(async () => root.render(React.createElement(Search, { onAdd: bottle => { added.push(bottle); } })));
  const field = document.getElementById('wedding-bottle-search');
  const set = value => { Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set.call(field, value); field.dispatchEvent(new dom.window.Event('input', { bubbles: true })); };
  await React.act(async () => { set('muscat'); });
  await React.act(async () => { await new Promise(resolve => setTimeout(resolve, 400)); });
  assert.match(requests[0] || '', /limit=12/, 'picker requests 12 results');

  // Size hint line renders from the card payload.
  const status = document.getElementById('wedding-search-options');
  const options = [...document.querySelectorAll('[role="option"]')];
  assert.equal(options.length, 1);
  assert.match(options[0].textContent, /Chateau Muscat/);
  assert.match(options[0].textContent, /75cl/);
  assert.match(options[0].textContent, /1L/);

  // One-click add uses the preferred standard size (75cl), not the mini format.
  await React.act(async () => options[0].click());
  assert.equal(added.length, 1);
  assert.equal(added[0].size, '75cl');

  // The expander lists every size; adding the 1L makes its own row. The list
  // closes after a successful add, so run the second search for the expander.
  await React.act(async () => { set('muscat'); });
  await React.act(async () => { await new Promise(resolve => setTimeout(resolve, 400)); });
  const expander = [...document.querySelectorAll('button')].find(button => /other sizes/i.test(button.textContent || ''));
  assert.ok(expander, 'multi-size result offers a size expander');
  await React.act(async () => expander.click());
  const sizeButtons = [...document.querySelectorAll('button')].filter(button => /^Add 1L/.test(button.textContent || ''));
  assert.equal(sizeButtons.length, 1);
  await React.act(async () => sizeButtons[0].click());
  assert.equal(added.length, 2);
  assert.equal(added[1].size, '1L');
  await env.cleanup();
});

test('single-size results add directly with that size and show no expander', async () => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/' });
  const env = mount(dom);
  global.fetch = () => Promise.resolve({ ok: true, json: async () => ({ success: true, data: { products: [{
    _id: 'b-1', name: 'Simple Bottle', slug: 'simple-bottle', sizes: [{ displayName: '75cl', pricing: { websitePrice: 8000 } }],
  }] } }) });
  const added = [];
  const Search = load('components/Weddings/CatalogueBottleSearch.tsx').default;
  const root = env.root;
  await React.act(async () => root.render(React.createElement(Search, { onAdd: bottle => { added.push(bottle); } })));
  const field = document.getElementById('wedding-bottle-search');
  await React.act(async () => { Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set.call(field, 'simple'); field.dispatchEvent(new dom.window.Event('input', { bubbles: true })); });
  await React.act(async () => { await new Promise(resolve => setTimeout(resolve, 400)); });
  const options = [...document.querySelectorAll('[role="option"]')];
  assert.equal(options.length, 1);
  assert.ok(![...document.querySelectorAll('button')].some(button => /other sizes/i.test(button.textContent || '')));
  await React.act(async () => options[0].click());
  assert.equal(added.length, 1);
  assert.equal(added[0].size, '75cl');
  await env.cleanup();
});
