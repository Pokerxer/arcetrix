const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module');
const ts = require('typescript'), React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const sourceRoot = path.resolve(__dirname, '../..');

function load(relative, mocks = {}) {
  const filename = path.join(sourceRoot, relative);
  const cache = new Map();
  function read(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const m = new Module(file, module); m.paths = module.paths; cache.set(file, m);
    m.require = request => {
      if (request in mocks) return mocks[request];
      if (request === '@/app/fonts') return { fraunces: { className: 'test-display-font' } };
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
      { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText, file);
    return m.exports;
  }
  return read(filename);
}

test('events page renders the /occasions calculator (one planner everywhere)', () => {
  const page = load('app/events/page.tsx', {
    '@/context/CartContext': { useCart: () => ({ addToCart: () => ({ success: true, isNewItem: true, cartItemId: 'x', newQuantity: 1, previousQuantity: 0 }) }) },
    '@/context/ProcurementContext': { useProcurement: () => ({ addItems: () => false, organization: undefined, organizations: [] }) },
    '@/context/AuthContext': { useAuth: () => ({ isAuthenticated: false, isLoading: false, user: null }) },
  });
  const html = renderToStaticMarkup(React.createElement(page.default));
  assert.equal((html.match(/<h1[ >]/g) || []).length, 1);
  assert.match(html, /How much drink for your event\?/);
  assert.match(html, /How the numbers are worked out/);
  for (const slug of ['weddings', 'corporate', 'house-parties', 'gifting']) assert(html.includes(`href="/occasions/${slug}"`), slug);
  assert.match(html, /id="occasion-planner"/); // OccasionWizard's section
  assert.doesNotMatch(html, /Smart event planner/); // the old EventPlanner is gone
  assert(String(page.metadata.alternates.canonical).endsWith('/events'));
  assert(page.metadata.description.length <= 160);
});

test('events page sitemap entry exists', () => {
  const sitemap = load('app/sitemap.ts');
  const body = fs.readFileSync(path.join(sourceRoot, 'app/sitemap.ts'), 'utf8');
  assert.match(body, /\/events/);
});
