const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module');
const ts = require('typescript'), React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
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
      { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText, file);
    return m.exports;
  }
  return read(filename);
}


// Occasion landing copy: every number must come from the planner's own math.
const { landingContent, landingQuestions, examplePour, isLandingSlug } = load('lib/occasionLanding.ts');
const { subpagePlan } = load('lib/occasionSubpagePlan.ts');
const { occasionPages } = load('lib/commercialPages.ts');

test('every occasion page has landing content', () => {
  for (const page of occasionPages) assert(isLandingSlug(page.slug), page.slug);
});

test('pour sheet numbers equal subpagePlan for the example inputs', () => {
  for (const slug of ['weddings', 'corporate', 'house-parties']) {
    const { example } = landingContent(slug);
    const plan = subpagePlan({ occasion: slug, guests: example.guests, hours: example.hours });
    const pour = examplePour(slug);
    const expected = Object.fromEntries(plan.lines.map(line => [line.key, line.bottles]));
    assert.deepEqual(Object.fromEntries(pour.lines.map(line => [line.key, line.quantity])), expected, slug);
    assert(pour.lines.every((line, i, all) => i === 0 || all[i - 1].quantity >= line.quantity), `${slug} sorted`);
  }
  assert.equal(examplePour('gifting').plan, undefined); // gifts: recipient groups, not a guest plan
});

test('the "how many drinks" answer quotes the same numbers and no prices', () => {
  for (const slug of ['weddings', 'corporate', 'house-parties', 'gifting']) {
    const questions = landingQuestions(slug);
    assert(questions.length >= 3, slug);
    for (const item of questions) assert.doesNotMatch(item.question + item.answer, /₦|NGN|naira|\bprice[sd]? (is|are) \d/i, slug);
    const pour = examplePour(slug);
    if (!pour) continue;
    assert.match(questions[0].question, slug === 'gifting' ? /How many bottles/ : /How many drinks/);
    for (const line of pour.lines) assert(questions[0].answer.includes(`${line.quantity} × ${line.label.toLowerCase()}`), `${slug} ${line.key}`);
  }
});

test('occasion descriptions fit the snippet length and stay unique', () => {
  const descriptions = occasionPages.map(page => page.description);
  assert(descriptions.every(text => text.length <= 160));
  assert.equal(new Set(descriptions).size, descriptions.length);
});
