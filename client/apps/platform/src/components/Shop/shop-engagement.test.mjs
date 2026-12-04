import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TASTE_CHIPS, activeTasteChip, tasteChipHref, splitForPlanner, PLANNER_INSERT_AFTER,
  bottleRequestMessage, recentTrayItems, BUDGET_CHIP, budgetChipActive, budgetChipHref,
} from './shop-engagement.ts';
import { readShopFilters } from './filterQuery.ts';

test('a chip is active only when ?flavor= is exactly its group, in any order', () => {
  assert.equal(activeTasteChip('smoky,peaty'), 'Smoky');
  assert.equal(activeTasteChip('Peaty, smoky'), 'Smoky');
  assert.equal(activeTasteChip('smoky'), null);
  assert.equal(activeTasteChip(''), null);
  assert.equal(activeTasteChip(null), null);
});

test('every chip has a distinct flavour group', () => {
  const groups = TASTE_CHIPS.map((c) => [...c.flavors].sort().join(','));
  assert.equal(new Set(groups).size, TASTE_CHIPS.length);
});

test('clicking a chip sets the flavour, keeps other params and drops the page', () => {
  assert.equal(
    tasteChipHref('/shop', 'category=whisky&page=3', 'Smoky'),
    '/shop?category=whisky&flavor=smoky%2Cpeaty',
  );
  assert.equal(tasteChipHref('/shop', 'flavor=fruity', 'Smoky'), '/shop?flavor=smoky%2Cpeaty');
});

test('clicking the active chip clears the flavour filter', () => {
  assert.equal(tasteChipHref('/shop', 'flavor=smoky,peaty&sort=newest&page=2', 'Smoky'), '/shop?sort=newest');
  assert.equal(tasteChipHref('/shop', 'flavor=smoky,peaty', 'Smoky'), '/shop');
});

test('the planner banner splits a page only when products follow it', () => {
  const twelve = Array.from({ length: 12 }, (_, i) => i);
  const [a, b] = splitForPlanner(twelve);
  assert.equal(a.length, PLANNER_INSERT_AFTER);
  assert.deepEqual(b, [8, 9, 10, 11]);
  assert.deepEqual(splitForPlanner([1, 2, 3, 4, 5, 6, 7, 8]), [[1, 2, 3, 4, 5, 6, 7, 8], []]);
});

test('the bottle request draft names the drink, collapsed and capped', () => {
  assert.match(bottleRequestMessage('  Macallan   18,\n70cl '), /source it for me\? Macallan 18, 70cl$/);
  assert.match(bottleRequestMessage(''), /couldn't find a drink/);
  assert.ok(bottleRequestMessage('x'.repeat(500)).length < 320);
});

test('recently viewed tray skips malformed, unlinkable and duplicate entries', () => {
  const raw = JSON.stringify([
    { _id: 'a', name: 'Glenfiddich 18', slug: 'glenfiddich-18', primaryImage: { url: 'https://img/a.jpg' } },
    { _id: 'a', name: 'Glenfiddich 18', slug: 'glenfiddich-18' },
    { _id: 'b', name: 'No slug' },
    { id: 'c', name: 'Merlot', slug: 'merlot', images: [{ url: 'https://img/c.jpg' }] },
    { _id: 'd', name: 'Gin', slug: 'gin', thumbImage: [] },
    null,
  ]);
  assert.deepEqual(recentTrayItems(raw), [
    { id: 'a', name: 'Glenfiddich 18', slug: 'glenfiddich-18', image: 'https://img/a.jpg' },
    { id: 'c', name: 'Merlot', slug: 'merlot', image: 'https://img/c.jpg' },
    { id: 'd', name: 'Gin', slug: 'gin', image: null },
  ]);
  assert.deepEqual(recentTrayItems('not json'), []);
  assert.deepEqual(recentTrayItems('{"a":1}'), []);
  assert.deepEqual(recentTrayItems(null), []);
  assert.equal(recentTrayItems(raw, 1).length, 1);
});

test('the budget chip is active only for maxPrice=25000 with no lower bound', () => {
  assert.equal(BUDGET_CHIP.label, 'Under ₦25k');
  assert.equal(budgetChipActive('maxPrice=25000'), true);
  assert.equal(budgetChipActive('category=wine&maxPrice=25000&page=2'), true);
  assert.equal(budgetChipActive('maxPrice=25000&minPrice=0'), true);
  assert.equal(budgetChipActive('maxPrice=25000&minPrice=5000'), false, 'a sidebar range is not the chip');
  assert.equal(budgetChipActive('maxPrice=30000'), false);
  assert.equal(budgetChipActive(''), false);
});

test('clicking the budget chip sets maxPrice, keeps other params and drops page and minPrice', () => {
  assert.equal(budgetChipHref('/shop', 'flavor=smoky,peaty&page=3'), '/shop?flavor=smoky%2Cpeaty&maxPrice=25000');
  assert.equal(budgetChipHref('/shop', 'minPrice=5000&maxPrice=90000'), '/shop?maxPrice=25000');
  assert.equal(budgetChipHref('/shop', ''), '/shop?maxPrice=25000');
});

test('clicking the active budget chip clears the price filter only', () => {
  assert.equal(budgetChipHref('/shop', 'category=wine&maxPrice=25000&page=2'), '/shop?category=wine');
  assert.equal(budgetChipHref('/shop', 'maxPrice=25000'), '/shop');
});

test('taste chips keep the budget cap, and the shop price state follows the chip URL', () => {
  assert.equal(tasteChipHref('/shop', 'maxPrice=25000', 'Smoky'), '/shop?maxPrice=25000&flavor=smoky%2Cpeaty');
  const bounds = { min: 1200, max: 2561000 };
  const on = readShopFilters(new URLSearchParams(budgetChipHref('/shop', '').split('?')[1]), bounds);
  assert.deepEqual(on.priceRange, { min: 1200, max: 25000 });
  const off = readShopFilters(new URLSearchParams(''), bounds);
  assert.deepEqual(off.priceRange, bounds, 'clearing the chip restores the sidebar bounds');
});
