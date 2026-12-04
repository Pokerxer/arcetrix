const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module');
const ts = require('typescript');

function load(file) {
  const source = fs.readFileSync(path.join(__dirname, file), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } });
  const m = new Module(file, module); m.paths = module.paths; m._compile(outputText, file);
  return m.exports;
}
const { visibleSizeLabel } = load('visibleSizeLabel.ts');

test('internal unit codes are hidden', () => {
  assert.equal(visibleSizeLabel('unit-single'), '');
  assert.equal(visibleSizeLabel('Unit_pack'), '');
  assert.equal(visibleSizeLabel('unit'), '');
});

test('real sizes and service units are kept; first non-empty label wins', () => {
  assert.equal(visibleSizeLabel('75cl (Standard)'), '75cl (Standard)');
  assert.equal(visibleSizeLabel('Per 5kg bag'), 'Per 5kg bag');
  assert.equal(visibleSizeLabel('Units of 6'), 'Units of 6');
  assert.equal(visibleSizeLabel(undefined, '', '  Set of 6 '), 'Set of 6');
  assert.equal(visibleSizeLabel(null, 'unit-single'), '');
  assert.equal(visibleSizeLabel(), '');
});
