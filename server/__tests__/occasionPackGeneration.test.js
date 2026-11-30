const test = require('node:test'); const assert = require('node:assert/strict');
const { generateOccasionList } = require('../services/occasionList.service');

// A wine offered in three formats: a mini, the standard 75cl bottle and a
// 6-bottle case SKU priced per case, plus a separate 1L bottle.
const sizes = [
  { label: '18.75cl', price: 2500, stock: 50 },
  { label: '75cl', price: 8000, stock: 50 },
  { label: '1L', price: 12000, stock: 50 },
  { label: '75cl (6 Pack)', price: 45000, stock: 8 },
];
const entry = (id, type, price = 8000, entrySizes = sizes) => ({ id, name: `Drink ${id}`, slug: `drink-${id}`, type, category: type, abv: 12, minPrice: price, totalStock: 100, sizes: entrySizes });
const catalog = entries => ({ loadCatalog: async () => ({ entries }), callClaude: async () => '{"items":[]}' });
const wineRequest = { categories: ['wine'], budget: 500000, guests: 40 };

test('the planner prefers the standard 75cl bottle over cheaper mini formats', async () => {
  const result = await generateOccasionList({ generation: { ...wineRequest, selections: [{ productId: 'wine', quantity: 1 }] }, conversationHistory: [] }, catalog([entry('wine', 'wine')]));
  const wine = result.generatedList.items.find(item => item.productId === 'wine');
  assert.equal(wine.size, '75cl');
  assert.equal(wine.unitPrice, 8000);
});

test('a 1L-only catalogue falls back to the 1L size', async () => {
  const result = await generateOccasionList({ generation: { ...wineRequest, selections: [{ productId: 'wine', quantity: 1 }] }, conversationHistory: [] }, catalog([entry('wine', 'wine', 12000, [sizes[0], sizes[2]])]));
  assert.equal(result.generatedList.items[0].size, '1L');
});

test('quantities price packs first at the pack price, remainder in bottles — one line per product', async () => {
  // Claude proposes 32 bottles of wine; the product has a 6-bottle case SKU.
  const result = await generateOccasionList({
    generation: wineRequest, conversationHistory: [],
  }, {
    loadCatalog: async () => ({ entries: [entry('wine', 'wine')] }),
    callClaude: async () => '{"items":[{"productId":"wine","quantity":32}]}',
  });
  const lines = result.generatedList.items.filter(item => item.productId === 'wine');
  assert.equal(lines.length, 1, 'one line per product, not one per format');
  const line = lines[0];
  assert.equal(line.size, '75cl', 'the line keeps the standard bottle size');
  assert.equal(line.quantity, 32, 'quantity stays in bottles');
  assert.equal(line.packSize, 6, 'the case SKU covers the packs');
  assert.equal(line.packPrice, 45000, 'pack lines use the case price');
  assert.equal(Math.round(line.lineTotal * 100), 5 * 45000 * 100 + 2 * 8000 * 100, '5 cases + 2 bottles priced packs-first');
});

test('a quantity below one case stays at plain bottle pricing', async () => {
  const result = await generateOccasionList({
    generation: wineRequest, conversationHistory: [],
  }, {
    loadCatalog: async () => ({ entries: [entry('wine', 'wine')] }),
    callClaude: async () => '{"items":[{"productId":"wine","quantity":4}]}',
  });
  const line = result.generatedList.items.find(item => item.productId === 'wine');
  assert.equal(line.quantity, 4);
  assert.equal(line.packSize, undefined);
  assert.equal(Math.round(line.lineTotal * 100), 3200000);
});

test('a quantity of whole cases prices entirely at the case price', async () => {
  const result = await generateOccasionList({
    generation: wineRequest, conversationHistory: [],
  }, {
    loadCatalog: async () => ({ entries: [entry('wine', 'wine')] }),
    callClaude: async () => '{"items":[{"productId":"wine","quantity":12}]}',
  });
  const line = result.generatedList.items.find(item => item.productId === 'wine');
  assert.equal(line.quantity, 12);
  assert.equal(Math.round(line.lineTotal * 100), 9000000);
  assert.match(result.response, /2 cases of 6 at ₦45,000/);
});

test('a tight budget prefers whole cases when they make more bottles affordable', async () => {
  // ₦53,000 buys 6 bottles (one case) but only 6 singles cost ₦48,000 — wait,
  // the point: ₦45,000 buys 6 bottles via a case although 6 singles cost ₦48,000.
  const result = await generateOccasionList({
    generation: { ...wineRequest, budget: 46000 }, conversationHistory: [],
  }, {
    loadCatalog: async () => ({ entries: [entry('wine', 'wine')] }),
    callClaude: async () => '{"items":[{"productId":"wine","quantity":12}]}',
  });
  const line = result.generatedList.items.find(item => item.productId === 'wine');
  assert.equal(line.quantity, 6, 'one case of 6 fits the budget where 6 singles (₦48,000) do not');
  assert.equal(Math.round(line.lineTotal * 100), 4500000);
});
