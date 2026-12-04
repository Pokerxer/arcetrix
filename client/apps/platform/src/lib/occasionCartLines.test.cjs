const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module');
const ts = require('typescript');
const sourceRoot = __dirname;

// Same loader as occasionListParse.test.cjs, plus `../` (purchase-quantity).
function load(relative) {
  const m = new Module(relative, module); m.paths = module.paths;
  m.require = request => {
    if (request.startsWith('./') || request.startsWith('../')) {
      const base = path.resolve(path.dirname(path.join(sourceRoot, relative)), request);
      const found = [base, `${base}.ts`].find(file => fs.existsSync(file) && fs.statSync(file).isFile());
      return load(path.relative(sourceRoot, found || base));
    }
    return require(request);
  };
  m._compile(ts.transpileModule(fs.readFileSync(path.join(sourceRoot, relative), 'utf8'),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, target: ts.ScriptTarget.ES2022 } }).outputText,
    path.join(sourceRoot, relative));
  return m.exports;
}

const { cartWants, resolveCartLine, settleCart, slugFromHref, remainingItemIds, BLOCK_REASON_TEXT } = load('occasionCartLines.ts');

const size = (id, label, stock, price = 1800, extra = {}) => ({ _id: id, size: label, stock, availability: 'available', pricing: { websitePrice: price }, ...extra });
const product = (sellers, extra = {}) => ({ _id: 'p1', slug: 'heineken', name: 'Heineken', availableAt: sellers, ...extra });
const seller = (id, sizes, tenant = 't1') => ({ _id: id, tenant: { _id: tenant, name: `Shop ${tenant}` }, sizes });

test('slugFromHref reads product links with and without a query', () => {
  assert.equal(slugFromHref('/product/heineken-lager?seller=a&size=b'), 'heineken-lager');
  assert.equal(slugFromHref('/product/moet%20brut'), 'moet brut');
  assert.equal(slugFromHref('/shop'), undefined);
  assert.equal(slugFromHref(undefined), undefined);
});

test('cartWants: own list — shop rows go to the cart, the rest to the team with a reason', () => {
  const { wants, blocked } = cartWants([
    { id: 'bottle-1', name: 'Heineken', size: 'Bottle 600ml', quantity: 48, unit: 'bottles', status: 'listed', href: '/product/heineken' },
    { id: 'bottle-2', name: 'Gulder', size: 'Bottle 60cl · cartons, pack size to confirm', quantity: 2, unit: 'cases', status: 'listed', href: '/product/gulder' },
    { id: 'bottle-3', name: 'Palm wine', size: '', quantity: 10, unit: 'bottles', status: 'source' },
    { id: 'bottle-4', name: 'Coke', size: 'Can 33cl', quantity: 0, unit: 'cans', status: 'listed', href: '/product/coke' },
  ]);
  assert.deepEqual(wants, [{ id: 'bottle-1', name: 'Heineken', quantity: 48, unit: 'bottles', slug: 'heineken', sizeLabel: 'Bottle 600ml' }]);
  assert.deepEqual(blocked.map(entry => [entry.id, entry.reason, entry.unit]), [['bottle-2', 'pack-size', 'cases'], ['bottle-3', 'not-in-shop', 'bottles']]);
});

test('cartWants: suggestions — picked brands carry their exact listing; generic rows need a brand', () => {
  const { wants, blocked } = cartWants([
    { id: 'auto-product-s1:z1', name: 'Gordon’s Gin', size: '75cl', quantity: 12, unit: 'bottles', status: 'picked', href: '/product/gordons?seller=s1&size=z1' },
    { id: 'auto-product-s2:z2', name: 'Unseen pick', size: '70cl', quantity: 3, unit: 'bottles', status: 'picked' },
    { id: 'auto-red-wine', name: 'Red wine', size: '75cl (assumed)', quantity: 40, unit: 'bottles', status: 'assumed' },
  ]);
  assert.deepEqual(wants, [
    { id: 'auto-product-s1:z1', name: 'Gordon’s Gin', quantity: 12, unit: 'bottles', slug: 'gordons', offerId: 's1:z1' },
    { id: 'auto-product-s2:z2', name: 'Unseen pick', quantity: 3, unit: 'bottles', offerId: 's2:z2' },
  ]);
  assert.deepEqual(blocked.map(entry => [entry.id, entry.reason]), [['auto-red-wine', 'brand-to-choose']]);
});

test('resolveCartLine: exact picked listing → cart line with identity and quantity, no price field', () => {
  const p = product([seller('s1', [size('z1', 'Bottle 600ml', 428), size('z2', 'Can 330ml', 1307)])]);
  const result = resolveCartLine({ id: 'auto-product-s1:z2', name: 'Heineken', quantity: 24, unit: 'cans', offerId: 's1:z2' }, p);
  assert.equal(result.ok, true);
  assert.equal(result.line.seller._id, 's1');
  assert.equal(result.line.size._id, 'z2');
  assert.equal(result.line.quantity, 24);
  assert.equal(result.line.product, p);
  assert.equal('price' in result.line, false);
});

test('resolveCartLine: own-list size label matches size or displayName, case and spacing ignored', () => {
  const p = product([seller('s1', [size('z1', '75cl', 9, 9000, { displayName: 'Bottle  75CL' })])]);
  assert.equal(resolveCartLine({ id: 'b', name: 'x', quantity: 2, unit: 'bottles', sizeLabel: 'bottle 75cl' }, p).ok, true);
  assert.equal(resolveCartLine({ id: 'b', name: 'x', quantity: 2, unit: 'bottles', sizeLabel: '75cl' }, p).ok, true);
  assert.equal(resolveCartLine({ id: 'b', name: 'x', quantity: 2, unit: 'bottles', sizeLabel: '1L' }, p).blocked.reason, 'size-gone');
});

test('resolveCartLine: out of stock, short stock and unreadable products stay with the team', () => {
  const out = product([seller('s1', [size('z1', '75cl', 0)])]);
  assert.equal(resolveCartLine({ id: 'b', name: 'x', quantity: 1, unit: 'bottles', sizeLabel: '75cl' }, out).blocked.reason, 'out-of-stock');
  const flagged = product([seller('s1', [size('z1', '75cl', 50, 9000, { availability: 'out_of_stock' })])]);
  assert.equal(resolveCartLine({ id: 'b', name: 'x', quantity: 1, unit: 'bottles', sizeLabel: '75cl' }, flagged).blocked.reason, 'out-of-stock');
  const unpriced = product([seller('s1', [size('z1', '75cl', 50, 0)])]);
  assert.equal(resolveCartLine({ id: 'b', name: 'x', quantity: 1, unit: 'bottles', sizeLabel: '75cl' }, unpriced).blocked.reason, 'out-of-stock');
  const short = product([seller('s1', [size('z1', '75cl', 5)]), seller('s2', [size('z9', '75cl', 7)], 't2')]);
  const shortResult = resolveCartLine({ id: 'b', name: 'x', quantity: 12, unit: 'bottles', sizeLabel: '75cl' }, short);
  assert.deepEqual([shortResult.blocked.reason, shortResult.blocked.available], ['short-stock', 7]);
  assert.equal(resolveCartLine({ id: 'b', name: 'x', quantity: 1, unit: 'bottles', sizeLabel: '75cl' }, null).blocked.reason, 'unreadable');
  assert.equal(resolveCartLine({ id: 'b', name: 'x', quantity: 1, unit: 'bottles', sizeLabel: '75cl' }, product([], { isGiftPackaging: true })).blocked.reason, 'unreadable');
});

test('resolveCartLine: several sellers → one that covers the whole quantity, most stock first', () => {
  const p = product([seller('s1', [size('z1', '75cl', 10)]), seller('s2', [size('z2', '75cl', 30)], 't2'), seller('s3', [size('z3', '75cl', 3)], 't3')]);
  const result = resolveCartLine({ id: 'b', name: 'x', quantity: 8, unit: 'bottles', sizeLabel: '75cl' }, p);
  assert.equal(result.line.seller._id, 's2');
  // A minimum order above one is not something the planner can promise.
  const minimum = product([seller('s1', [size('z1', '75cl', 50, 9000, { minOrderQuantity: 6 })])]);
  assert.equal(resolveCartLine({ id: 'b', name: 'x', quantity: 12, unit: 'bottles', sizeLabel: '75cl' }, minimum).blocked.reason, 'out-of-stock');
});

test('remainingItemIds + every reason has customer copy', () => {
  assert.deepEqual([...remainingItemIds([{ id: 'a' }, { id: 'b' }])], ['a', 'b']);
  for (const reason of ['not-in-shop', 'brand-to-choose', 'pack-size', 'out-of-stock', 'short-stock', 'size-gone', 'unreadable']) assert.ok(BLOCK_REASON_TEXT[reason]);
});

test('a brand-not-chosen row is bought as its suggested brands; all or nothing per row', () => {
  const gin = { id: 'auto-gin', name: 'Gin', size: 'Planned 1 bottle of 75cl', quantity: 2, unit: 'bottles', status: 'assumed',
    basis: [{ id: 's1:z1', name: 'Gin One', units: 1, href: '/product/gin-one?seller=s1' }, { id: 's2:z2', name: 'Gin Two', units: 1 }] };
  const rum = { ...gin, id: 'auto-rum', name: 'Rum', basis: [{ id: 's3:z3', name: 'Rum One', units: 1 }] };
  const bare = { id: 'auto-water', name: 'Water', size: '75cl (assumed)', quantity: 5, unit: 'bottles', status: 'assumed' };
  const rows = [gin, rum, bare];
  const { wants, blocked } = cartWants(rows);
  assert.deepEqual(wants.map(w => [w.id, w.offerId, w.quantity, w.rowId, w.slug]), [
    ['auto-gin::s1:z1', 's1:z1', 1, 'auto-gin', 'gin-one'], ['auto-gin::s2:z2', 's2:z2', 1, 'auto-gin', undefined], ['auto-rum::s3:z3', 's3:z3', 1, 'auto-rum', undefined]]);
  assert.deepEqual(blocked.map(b => [b.id, b.reason]), [['auto-water', 'brand-to-choose']]);
  // Every brand stands alone: gin's two go in; rum's one brand is out of stock and is listed for the team.
  const rum2 = { ...rum, basis: [{ id: 's3:z3', name: 'Rum One', units: 1 }, { id: 's4:z4', name: 'Rum Two', units: 1 }] };
  const rows2 = [gin, rum2, bare];
  const split = cartWants(rows2);
  const resolved = new Map([
    ['auto-gin::s1:z1', { line: { id: 'auto-gin::s1:z1' } }], ['auto-gin::s2:z2', { line: { id: 'auto-gin::s2:z2' } }],
    ['auto-rum::s3:z3', { blocked: { id: 'auto-rum::s3:z3', name: 'Rum One', quantity: 1, unit: 'bottles', reason: 'out-of-stock' } }],
    ['auto-rum::s4:z4', { line: { id: 'auto-rum::s4:z4' } }]]);
  const settled = settleCart(rows2, split.wants, split.blocked, resolved);
  assert.deepEqual(settled.lines.map(l => l.id), ['auto-gin::s1:z1', 'auto-gin::s2:z2', 'auto-rum::s4:z4']);
  assert.equal(settled.rowsInCart, 2);
  assert.deepEqual(settled.blocked.map(b => [b.id, b.name, b.reason, b.rowId]), [['auto-rum::s3:z3', 'Rum One', 'out-of-stock', 'auto-rum'], ['auto-water', 'Water', 'brand-to-choose', undefined]]);
  assert.deepEqual([...remainingItemIds(settled.blocked)], ['auto-rum', 'auto-water']);
});

test('Extras shop products go in the cart; one with no size label takes any sellable size', () => {
  const glasses = { id: 'extra-glassware-p9', name: 'Wine glasses', size: '', quantity: 24, unit: 'bottles', status: 'listed', href: '/product/wine-glasses', item: true };
  const { wants, blocked } = cartWants([glasses]);
  assert.deepEqual(blocked, []);
  assert.equal(wants[0].anySize, true); assert.equal(wants[0].slug, 'wine-glasses');
  const ok = resolveCartLine(wants[0], product([seller('s1', [size('z1', 'Pack of 6', 100)])]));
  assert.equal(ok.ok, true); assert.equal(ok.line.quantity, 24);
  const out = resolveCartLine(wants[0], product([seller('s1', [size('z1', 'Pack of 6', 0)])]));
  assert.equal(out.ok, false); assert.equal(out.blocked.item, true);
});
