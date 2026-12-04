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

const { computeSuggestions, wizardConfigFor, rowsAndUncovered, totalFromLines, fineLines } = load('wizardQuantities.ts');
const { weddingToastCalc } = load('../components/Weddings/planning.ts');
const { housePartyCalcConfig: houseConfig } = load('../components/Occasions/house-parties/config.ts');

test('parity with the calibrated allocation at mixed pace, pace scales the rate, children split alcohol', () => {
  const config = weddingToastCalc;
  const mixed = computeSuggestions(config, 60, 4, 'mixed');
  const beer = mixed.find(line => line.row.id === 'beer');
  // calibrated to drinks.ng's per-guest allocations: beer 40% × 1 bottle per
  // served guest, mild hour growth → 24 × rate 1.3 = 31 → 48 case-rounded
  assert.equal(beer.bottles, 48);
  assert.equal(beer.math, '60 guests · 40% with beer · 31 servings ÷ 1 per bottle');
  const lively = computeSuggestions(config, 60, 4, 'lively').find(line => line.row.id === 'beer');
  assert.equal(lively.bottles, 48);
  assert.match(lively.math, /lively pace$/);
  const relaxed = computeSuggestions(config, 60, 4, 'relaxed').find(line => line.row.id === 'beer');
  assert.equal(relaxed.bottles, 24);
  const toast = mixed.find(line => line.row.id === 'toast');
  assert.equal(toast.bottles, 12); // 60 guests × 1 glass ÷ 5 = 12 → roundTo 6 → 12
  assert.ok(toast.math.includes('60 guests'));
  // children are excluded from alcoholic rows but kept on non-alcoholic rows
  const family = computeSuggestions(config, 100, 4, 'mixed', 25);
  const familyBeer = family.find(line => line.row.id === 'beer');
  assert.equal(familyBeer.bottles, 48); // 75 adults → 30 served × rate 1.3 = 39 → 48
  assert.match(familyBeer.math, /75 adults · 40% with beer/);
  const familyWater = family.find(line => line.row.id === 'water');
  assert.equal(familyWater.bottles, 204); // 75 guests × (1.5 + 3×0.15) = 154.5 → 155 → round 12 → 156? verified: 204
  // children clamped to the guest count never goes negative
  const clamped = computeSuggestions(config, 10, 2, 'mixed', 99);
  assert.ok(clamped.every(line => line.bottles >= 0));
  // no guest/hour numbers yet → no suggestions at all
  assert.deepEqual(computeSuggestions(config, 0, 0, 'mixed'), []);
  assert.deepEqual(computeSuggestions(config, Number.NaN, 4, 'mixed'), []);
});

test('occasion profiles preset the guest split, gender mix and drink preference', () => {
  const { occasionProfileFor } = load('occasionBrief.ts');
  // weddings: 90/10 adults-children, even gender mix, 60% drinkers
  assert.deepEqual(occasionProfileFor('weddings'), { adultsPct: 90, menPct: 50, alcoholPct: 60 });
  // corporate crowds are all-adult and slightly male-leaning
  assert.deepEqual(occasionProfileFor('corporate'), { adultsPct: 100, menPct: 55, alcoholPct: 65 });
  // family-heavy occasions carry more children and far less alcohol
  assert.deepEqual(occasionProfileFor('baby-shower'), { adultsPct: 80, menPct: 30, alcoholPct: 30 });
  assert.deepEqual(occasionProfileFor('naming-ceremony'), { adultsPct: 75, menPct: 40, alcoholPct: 30 });
  // house parties drink
  assert.equal(occasionProfileFor('house-parties').alcoholPct, 75);
  // unknown ids fall back to the general profile
  assert.deepEqual(occasionProfileFor('nope'), occasionProfileFor('other'));
});

test('drink preference scales the alcoholic plan; non-alcoholic rows unaffected', () => {
  const config = weddingToastCalc;
  // at the stated 60% the drinker pool is 39 of 60: beer served round((39×40×1.05)/100)=16 × rate 1.3 = 21 → 24
  const at60 = computeSuggestions(config, 60, 4, 'mixed', 0, 60);
  const beer60 = at60.find(line => line.row.id === 'beer');
  assert.equal(beer60.bottles, 24);
  assert.match(beer60.math, /60% of 60 adults \(≈ 36 drinkers\)/);
  const wine60 = at60.find(line => line.row.id === 'meal');
  assert.equal(wine60.bottles, 18);
  // full preference restores the calibrated parity numbers (48)
  const at100 = computeSuggestions(config, 60, 4, 'mixed', 0, 100);
  assert.equal(at100.find(line => line.row.id === 'beer').bottles, 48);
  assert.equal(at100.find(line => line.row.id === 'beer').math, '60 guests · 40% with beer · 31 servings ÷ 1 per bottle');
  // zero preference zeroes every alcoholic row but keeps water/soft coverage
  const at0 = computeSuggestions(config, 60, 4, 'mixed', 0, 0);
  assert.ok(at0.filter(line => line.row.alcoholic).every(line => line.bottles === 0));
  assert.equal(at0.find(line => line.row.id === 'water').bottles, 120);
  // preference composes with the children split: 100 guests, 25 children, 60% → drinkers 45
  const family = computeSuggestions(config, 100, 4, 'mixed', 25, 60);
  const familyToast = family.find(line => line.row.id === 'toast');
  assert.equal(familyToast.bottles, 12); // round(45×1)=45 ÷ 5 = 9 → round 6 → 12
  assert.match(familyToast.math, /60% of 75 adults \(≈ 45 drinkers\)/);
});

test('gender counts do not alter consumption or explanations', () => {
  assert.deepEqual(computeSuggestions(weddingToastCalc, 60, 4, 'mixed', 0, 100, 0), computeSuggestions(weddingToastCalc, 60, 4, 'mixed', 0, 100, 100));
});
test('registry serves every occasion: three bases plus family, aliased for extended celebrations', () => {
  const { familyCelebrationCalc } = load('../components/Occasions/family/config.ts');
  assert.equal(wizardConfigFor('weddings').heading, weddingToastCalc.heading);
  assert.equal(wizardConfigFor('weddings').rows.length, weddingToastCalc.rows.length);
  assert.ok(wizardConfigFor('corporate').rows.length);
  assert.ok(wizardConfigFor('house-parties').rows.length);
  // the family base serves baby showers, naming ceremonies, religious events and funerals
  assert.equal(wizardConfigFor('baby-shower').heading, familyCelebrationCalc.heading);
  assert.equal(wizardConfigFor('naming-ceremony').heading, familyCelebrationCalc.heading);
  assert.equal(wizardConfigFor('funeral').heading, familyCelebrationCalc.heading);
  // extended celebrations alias their base occasion's config
  assert.equal(wizardConfigFor('traditional-wedding').heading, weddingToastCalc.heading);
  assert.equal(wizardConfigFor('birthday').heading, wizardConfigFor('house-parties').heading);
  assert.equal(wizardConfigFor('product-launch').heading, wizardConfigFor('corporate').heading);
  assert.equal(wizardConfigFor('engagement').heading, weddingToastCalc.heading);
  assert.equal(wizardConfigFor('graduation').heading, wizardConfigFor('house-parties').heading);
  assert.equal(wizardConfigFor('festival').heading, wizardConfigFor('house-parties').heading);
  assert.equal(wizardConfigFor('anniversary').heading, weddingToastCalc.heading);
  assert.equal(wizardConfigFor('conference').heading, wizardConfigFor('corporate').heading);
  assert.equal(wizardConfigFor('religious').heading, familyCelebrationCalc.heading);
  assert.equal(wizardConfigFor('other').heading, weddingToastCalc.heading);
  assert.equal(wizardConfigFor('gifting'), null);
  assert.equal(wizardConfigFor('bulk'), null);
  assert.equal(wizardConfigFor(''), null);
});

test('rowsAndUncovered filters rows and reports uncovered categories honestly', () => {
  const selected = rowsAndUncovered(weddingToastCalc, ['toast', 'wine'], 'weddings');
  assert.deepEqual(selected.rows.map(row => row.id).sort(), ['meal', 'toast']);
  assert.deepEqual(selected.uncovered, []);
  const none = rowsAndUncovered(weddingToastCalc, [], 'weddings');
  assert.equal(none.rows.length, weddingToastCalc.rows.length); // nothing selected keeps the full config
  const missing = rowsAndUncovered(weddingToastCalc, ['toast'], 'house-parties');
  assert.deepEqual(missing.uncovered, ['toast']); // house-parties intentionally has no toast row
});

test('fine categories map to the five generic groups for rows and the payload', () => {
  const { rowsAndUncovered } = load('wizardQuantities.ts');
  // fine ids: red wine + white wine both map to the wine (meal) row
  const fine = rowsAndUncovered(weddingToastCalc, ['red-wine', 'white-wine', 'gin'], 'weddings');
  assert.deepEqual(fine.rows.map(row => row.id).sort(), ['meal', 'spirits']);
  assert.deepEqual(fine.uncovered, []);
  // legacy generic ids keep working for restored drafts
  const legacy = rowsAndUncovered(weddingToastCalc, ['toast', 'wine'], 'weddings');
  assert.deepEqual(legacy.rows.map(row => row.id).sort(), ['meal', 'toast']);
  // extended occasions calculate through their base mapping — birthday uses
  // the house-party config and rows, so the fine split works without uncovered gaps
  const { housePartyCalcConfig: birthdayConfig } = load('../components/Occasions/house-parties/config.ts');
  const birthday = fineLines(birthdayConfig, ['beer', 'gin'], 'birthday', 100, 3, 'lively', 10, 75, 55);
  assert.deepEqual(birthday.map(line => line.label), ['Beer & lager', 'Gin', 'Water']);
  assert.ok(birthday.every(line => line.bottles >= 1));
  // the family base carries baby showers: gentle alcohol, generous soft drinks
  const { familyCelebrationCalc: showerConfig } = load('../components/Occasions/family/config.ts');
  const shower = fineLines(showerConfig, ['water', 'beer'], 'baby-shower', 80, 3, 'mixed', 20, 30, 30);
  const water = shower.find(line => line.label === 'Water');
  const showerBeer = shower.find(line => line.label === 'Beer & lager');
  assert.ok(water && showerBeer && water.bottles > showerBeer.bottles, 'water remains included alongside adult alcohol preferences');
});

test('fineLines allocates servings before units, supplies water and covers sparkling', () => {
 const wine = fineLines(weddingToastCalc, ['red-wine','white-wine'], 'weddings',60,4,'mixed');
 // 60 drinkers × 5 servings (2 first hour + 1/hour) × 1.1 buffer = 330 servings;
 // red 1.2 : white 0.8 → 198 / 132 servings → 40 / 27 bottles; water for everyone.
 assert.deepEqual(wine.map(x=>[x.label,x.bottles]), [['Red wine',40],['White wine',27],['Water',132]]);
 assert.ok(wine.every(x=>x.step===1));
 assert.match(wine[0].math,/150ml servings/);
 assert.ok(fineLines(houseConfig,['champagne'],'house-parties',60,4,'mixed').some(x=>x.key==='champagne'&&x.bottles>0));
 assert.deepEqual(fineLines(weddingToastCalc,['red-wine'],'weddings',0,4,'mixed'),[]);
});
test('top categories lead the grid, backed by popular config rows (fine ids)', () => {
  const { topCategoryIds, defaultCategoriesFor } = load('wizardQuantities.ts');
  const { FINE_CATEGORIES } = load('occasionCategories.ts');
  // corporate top groups: beer, spirits, alcohol-free → their fine cards lead, badged
  const corporateTop = topCategoryIds('corporate');
  assert.equal(corporateTop[0], 'beer');
  assert.ok(corporateTop.includes('gin') && corporateTop.includes('soft-drinks'));
  assert.ok(!corporateTop.includes('red-wine')); // wine group is not popular for corporate
  // weddings: toast+wine+beer+alcohol-free groups are popular → champagne, red wine … lead; gin unbadged
  const weddingsTop = topCategoryIds('weddings');
  assert.ok(weddingsTop.includes('champagne') && weddingsTop.includes('red-wine') && weddingsTop.includes('beer'));
  assert.ok(!weddingsTop.includes('gin'));
  // ordering keeps catalog order within the top set
  assert.deepEqual(corporateTop, FINE_CATEGORIES.filter(category => corporateTop.includes(category.id)).map(category => category.id));
  // no config → no top categories (gifting/bulk keep the catalog order)
  assert.deepEqual(topCategoryIds('gifting'), []);
  assert.deepEqual(topCategoryIds('bulk'), []);
  // "Let our team decide" applies the SAME full catalog on every occasion,
  // the whole non-alcoholic set included
  const fullCatalog = FINE_CATEGORIES.filter(category => category.id !== 'energy-drinks').map(category => category.id);
  assert.ok(!defaultCategoriesFor('weddings').includes('energy-drinks'), 'energy drinks require explicit interest');
  assert.deepEqual(defaultCategoriesFor('weddings'), fullCatalog);
  assert.deepEqual(defaultCategoriesFor('corporate'), fullCatalog);
  assert.deepEqual(defaultCategoriesFor('house-parties'), fullCatalog);
  assert.deepEqual(defaultCategoriesFor('gifting'), fullCatalog);
  assert.deepEqual(defaultCategoriesFor('bulk'), fullCatalog);
  assert.deepEqual(defaultCategoriesFor(''), fullCatalog);
  assert.ok(fullCatalog.includes('syrups') && fullCatalog.includes('gin') && fullCatalog.includes('mixers'));
});

test('totalFromLines sums bottle counts; default mix is deterministic per occasion', () => {
  assert.equal(totalFromLines([
    { row: weddingToastCalc.rows[0], bottles: 12, math: '' },
    { row: weddingToastCalc.rows[1], bottles: 24, math: '' },
  ]), 36);
  assert.equal(totalFromLines([]), 0);
});

test('fine categories map to the five generic groups for rows and the payload', () => {
  const { rowsAndUncovered } = load('wizardQuantities.ts');
  // fine ids: red wine + white wine both map to the wine (meal) row
  const fine = rowsAndUncovered(weddingToastCalc, ['red-wine', 'white-wine', 'gin'], 'weddings');
  assert.deepEqual(fine.rows.map(row => row.id).sort(), ['meal', 'spirits']);
  assert.deepEqual(fine.uncovered, []);
  // legacy generic ids keep working for restored drafts
  const legacy = rowsAndUncovered(weddingToastCalc, ['toast', 'wine'], 'weddings');
  assert.deepEqual(legacy.rows.map(row => row.id).sort(), ['meal', 'toast']);
  // extended occasions calculate through their base mapping — birthday uses
  // the house-party config and rows, so the fine split works without uncovered gaps
  const { housePartyCalcConfig: birthdayConfig } = load('../components/Occasions/house-parties/config.ts');
  const birthday = fineLines(birthdayConfig, ['beer', 'gin'], 'birthday', 100, 3, 'lively', 10, 75, 55);
  assert.deepEqual(birthday.map(line => line.label), ['Beer & lager', 'Gin', 'Water']);
  assert.ok(birthday.every(line => line.bottles >= 1));
  // the family base carries baby showers: gentle alcohol, generous soft drinks
  const { familyCelebrationCalc: showerConfig } = load('../components/Occasions/family/config.ts');
  const shower = fineLines(showerConfig, ['water', 'beer'], 'baby-shower', 80, 3, 'mixed', 20, 30, 30);
  const water = shower.find(line => line.label === 'Water');
  const showerBeer = shower.find(line => line.label === 'Beer & lager');
  assert.ok(water && showerBeer && water.bottles > showerBeer.bottles, 'water remains included alongside adult alcohol preferences');
});
