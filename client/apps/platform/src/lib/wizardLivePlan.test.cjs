const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module');
const ts = require('typescript');
const sourceRoot = __dirname;

function load(relative, mocks = {}) {
  const m = new Module(relative, module); m.paths = module.paths;
  m.require = request => {
    if (request in mocks) return mocks[request];
    if (request.startsWith('@/')) {
      const alias = path.resolve(sourceRoot, '..', request.slice(2));
      const found = [alias, `${alias}.ts`, `${alias}.tsx`, path.join(alias, 'index.ts')].find(file => fs.existsSync(file) && fs.statSync(file).isFile());
      return load(path.relative(sourceRoot, found || alias).split(path.sep).join('/'));
    }
    if (request.startsWith('./') || request.startsWith('../')) {
      const base = request.startsWith('../') ? path.resolve(sourceRoot, request) : path.resolve(path.dirname(path.join(sourceRoot, relative)), request);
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



const { liveWizardState, livePlanLines, liveTypeLines, planningInputKey } = load('wizardLivePlan.ts');
const { initialWizardState } = load('wizardState.ts');
const { wizardDraftPatch } = load('wizardBrief.ts');
const base={...initialWizardState,occasion:'corporate',guests:'300',hours:'4',alcoholPct:65,categories:['beer','red-wine','water','juice'],items:[]};
test('liveTypeLines groups fine quantities by wizard type, totals preserved',()=>{
  const fine=livePlanLines(base);
  const types=liveTypeLines(base);
  // each type row sums its member drinks; the grand total is unchanged
  assert.equal(types.reduce((s,l)=>s+l.bottles,0),fine.reduce((s,l)=>s+l.bottles,0));
  const wine=types.find(l=>l.key==='wine');
  const beer=types.find(l=>l.key==='beer');
  const nonAlcoholic=types.find(l=>l.key==='non-alcoholic');
  assert.ok(wine && wine.alcoholic && wine.bottles===fine.filter(l=>['red-wine','white-wine','rose-wine','fortified-wine'].includes(l.key)).reduce((s,l)=>s+l.bottles,0));
  assert.ok(beer && beer.alcoholic && beer.bottles>0);
  assert.ok(nonAlcoholic && !nonAlcoholic.alcoholic && nonAlcoholic.bottles>0);
  // water auto-included by the engine shows under Non-alcoholic even in alcohol-heavy plans
  assert.ok(nonAlcoholic.bottles>=fine.find(l=>l.key==='water').bottles);
  // types with nothing selected do not appear
  assert.ok(!types.some(l=>l.key==='sparkling'), 'unselected types stay out');
  // with no categories at all there are no type rows
  assert.deepEqual(liveTypeLines({...base,categories:[]}),[]);
});

test('automatic list is populated without copying; adding/removing categories updates every row',()=>{
 const first=liveWizardState(base);
 assert.ok(first.items.some(x=>x.name==='Juice'));
 const added=liveWizardState({...first,categories:[...first.categories,'sparkling-wine','whisky']});
 assert.ok(added.items.some(x=>x.name==='Sparkling wine'));
 assert.ok(added.items.some(x=>x.name.startsWith('Whisky')));
 const removed=liveWizardState({...added,categories:['beer']});
 assert.deepEqual(removed.items.map(x=>x.name),['Beer & lager','Water']);
 const total=state=>state.items.reduce((s,x)=>s+Number(x.quantity),0);
 assert.equal(total(added),Object.values(added.suggested).reduce((s,x)=>s+x,0));
 assert.deepEqual(wizardDraftPatch(added).items,added.items);
});
test('guest and duration changes refresh quantities; overrides reset when inputs change',()=>{
 const initial=liveWizardState(base);
 const override=liveWizardState({...initial,suggested:{...initial.suggested,beer:1},suggestionInputsKey:planningInputKey(initial)});
 assert.equal(override.items.find(x=>x.name==='Beer & lager').quantity,'1');
 const changed=liveWizardState({...override,guests:'400',hours:'6'});
 assert.ok(Number(changed.items.find(x=>x.name==='Beer & lager').quantity)>Number(initial.items.find(x=>x.name==='Beer & lager').quantity));
 assert.deepEqual(liveWizardState({...base,categories:[]}).items,[]);
});
test('type adjustments flow through the plan, signature and type rows',()=>{
  // planningInputKey includes the adjustments, so per-drink overrides reset when they change
  const withScale={...base,typeScales:{spirits:1.5}};
  assert.notEqual(planningInputKey(withScale),planningInputKey(base));
  // liveTypeLines reflects the adjusted totals; totals move accordingly
  const types=liveTypeLines(withScale);
  const usual=liveTypeLines(base);
  const spirits=types.find(l=>l.key==='spirits');
  const beer=types.find(l=>l.key==='beer');
  assert.ok(beer, 'beer row present (beer selected in base)');
  assert.ok(!spirits, 'no spirits row when no spirits selected');
  // beer row unaffected by a spirits adjustment; NA untouched too
  const beerUsual=usual.find(l=>l.key==='beer');
  assert.equal(beer.bottles,beerUsual.bottles);
  // a beer adjustment scales the beer row: ×1.25 → 193 grows to 241
  const beerScaled=liveTypeLines({...base,typeScales:{beer:1.25}}).find(l=>l.key==='beer');
  assert.ok(beerScaled.bottles>beerUsual.bottles);
  assert.ok(Math.abs(beerScaled.bottles-Math.ceil((Number(beerUsual.bottles)/1.1)*1.1*1.25))<=2);
});
test('manual and funded lists remain explicit; automatic mode replaces them with complete demand',()=>{
 const manual={...base,buildMode:'own',items:[{id:'funded-water',name:'Spring water',size:'500ml',unit:'bottles',quantity:'4'}]};
 assert.deepEqual(liveWizardState(manual).items,manual.items);
 const auto=liveWizardState({...manual,buildMode:'suggestions'});
 assert.ok(auto.items.length>1);
 assert.ok(!auto.items.some(x=>x.id==='funded-water'));
 const children=liveWizardState({...base,children:'300'});
 assert.ok(children.items.every(x=>!['Beer & lager','Red wine'].includes(x.name)));
});
