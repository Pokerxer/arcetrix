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
      if (request === '@/context/AuthContext') return { useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { role: 'customer' } }) };
      if (request === '@/context/TenantContext') return { useTenant: () => ({ tenant: null }) };
      if (request === '@/lib/fetchWithAuth') return { fetchWithAuth: (...args) => global.fetch(...args) };
      if (request === 'next/link') return { __esModule: true, default: ({ children, ...props }) => React.createElement('a', props, children) };
      if (request === 'next/image') return { __esModule: true, default: props => React.createElement('img', props) };
      if (request === '@/app/fonts') return { fraunces: { className: 'test-display-font' } };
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

test('house-parties subpage docs are complete, honest and use unique Nigeria-phrased slugs', () => {
  const { housePartiesSubpages } = load('lib/occasions/house-parties.ts');
  assert.equal(housePartiesSubpages.length, 2);
  const slugs = housePartiesSubpages.map(entry => entry.slug);
  assert.deepEqual(slugs, ['cocktails', 'birthday']);
  for (const entry of housePartiesSubpages) {
    assert(entry.title.includes('Nigeria'), entry.slug + ' title must carry Nigeria search phrasing');
    for (const field of ['heading', 'description', 'intro']) assert.ok(String(entry[field]).length > 30, entry.slug + ' ' + field);
    assert.ok(entry.sections.length >= 2 && entry.sections.length <= 3, entry.slug + ' section count');
    for (const section of entry.sections) assert.ok(section.heading && section.text);
    assert.ok(entry.checklist.length >= 1, entry.slug + ' checklist');
    assert.ok(entry.shelves.length >= 3 && entry.shelves.length <= 4, entry.slug + ' shelf link count');
    for (const shelf of entry.shelves) assert.ok(shelf.href.startsWith('/shop?category=') || shelf.href.startsWith('/shop'), shelf.href);
    const joined = ['', ...entry.sections.map(section => section.text)].join(' ').toLowerCase();
    assert.match(joined, /18|eighteen/, entry.slug + ' must carry the 18+ alcohol rule');
    assert.match(joined, /not guaranteed|never guaranteed/, entry.slug + ' must not promise delivery');
    assert.match(joined, /not included|arrange/, entry.slug + ' must say what the order excludes');
  }
});
