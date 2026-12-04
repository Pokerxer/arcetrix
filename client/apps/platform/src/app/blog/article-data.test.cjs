const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

function loadTypeScript(filename) {
  const target = path.join(__dirname, filename);
  const fixture = new Module(target, module);
  fixture.paths = module.paths;
  fixture.require = request => request === './whiskyGuideCopy'
    ? loadTypeScript('whiskyGuideCopy.ts')
    : require(request);
  fixture._compile(ts.transpileModule(fs.readFileSync(target, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText, target);
  return fixture.exports;
}

test('article and navigation requests start together and preserve results', async () => {
  const api = loadTypeScript('api.ts');
  const originalFetch = global.fetch;
  const requests = [];
  const releases = [];
  global.fetch = url => {
    requests.push(url);
    return new Promise(resolve => releases.push(resolve));
  };
  try {
    const result = api.getArticleData('wine guide');
    assert.equal(requests.length, 2, 'both requests must start before either completes');
    assert.match(requests[0], /slug\/wine%20guide/);
    const post = { _id: '1', title: 'Wine guide', slug: 'wine-guide', createdAt: '2026-01-01' };
    releases[0]({ ok: true, json: async () => post });
    releases[1]({ ok: true, json: async () => ({ posts: [post] }) });
    const data = await result;
    assert.equal(data.post.title, 'Wine guide');
    assert.equal(data.posts[0].slug, 'wine-guide');
  } finally { global.fetch = originalFetch; }
});
