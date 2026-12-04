const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module');
const ts = require('typescript');
const sourceRoot = path.resolve(__dirname, '..');
function load(relative) {
  const m = new Module(relative, module); m.paths = module.paths;
  m.require = request => {
    if (request.startsWith('@/') || request.startsWith('./') || request.startsWith('../')) {
      const base = request.startsWith('@/') ? path.resolve(sourceRoot, request.slice(2)) : path.resolve(path.dirname(path.join(sourceRoot, relative)), request);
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
const { signalWithTimeout, timedSignal } = load('lib/abortSignal.ts');

test('timedSignal aborts with TimeoutError after ms and reports its own timeout', async () => {
  const parent = new AbortController();
  const { signal, didTimeOut } = timedSignal(parent.signal, 10);
  const reason = await new Promise(resolve =>
    signal.addEventListener('abort', () => resolve(signal.reason), { once: true }));
  assert.equal(reason?.name, 'TimeoutError', 'the self-timeout carries the TimeoutError name');
  assert.equal(didTimeOut(), true, 'didTimeOut distinguishes the timeout from other aborts');
});

test('timedSignal reports false when the PARENT aborts (unmount), not the timer', () => {
  const parent = new AbortController();
  const { signal, didTimeOut } = timedSignal(parent.signal, 10000);
  parent.abort();
  assert.equal(signal.aborted, true);
  assert.equal(didTimeOut(), false, 'an unmount abort must never be reported as a timeout');
});

test('timedSignal aborts immediately with the parent reason when the parent already aborted', () => {
  const parent = new AbortController();
  const reason = new Error('unmounted');
  parent.abort(reason);
  const { signal, didTimeOut } = timedSignal(parent.signal, 10000);
  assert.equal(signal.aborted, true);
  assert.equal(signal.reason, reason);
  assert.equal(didTimeOut(), false);
});

test('signalWithTimeout wrapper keeps aborting after the timeout', async () => {
  const parent = new AbortController();
  const signal = signalWithTimeout(parent.signal, 10);
  const reason = await new Promise(resolve =>
    signal.addEventListener('abort', () => resolve(signal.reason), { once: true }));
  assert.equal(signal.aborted, true);
  assert.equal(reason?.name, 'TimeoutError');
});
