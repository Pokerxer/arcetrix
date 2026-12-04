import test from 'node:test';
import assert from 'node:assert/strict';
import { shelfProducts, visibleShelves, cartReminderSummary, BUDGET_SHELF_MAX } from './home-engagement.ts';

const items = [{ price: 12_000 }, { price: BUDGET_SHELF_MAX }, { price: 60_000 }, { price: 0 }, { price: null }];

test('budget shelf keeps priced products at or under the ceiling', () => {
  assert.deepEqual(shelfProducts(items, 'budget'), [{ price: 12_000 }, { price: BUDGET_SHELF_MAX }]);
  assert.equal(shelfProducts(items, 'all'), items);
});

test('shelf tabs hide when the budget shelf is empty or the same as All', () => {
  assert.deepEqual(visibleShelves(items), ['all', 'budget']);
  assert.deepEqual(visibleShelves([{ price: 90_000 }]), []);
  assert.deepEqual(visibleShelves([{ price: 9_000 }, { price: 10_000 }]), []);
  assert.deepEqual(visibleShelves([]), []);
});

test('admin-flagged shelves appear only when they have products', () => {
  assert.deepEqual(visibleShelves([{ price: 90_000 }], { staff: [{}], gift: [] }), ['all', 'staff']);
  assert.deepEqual(visibleShelves(items, { staff: [{}], gift: [{}] }), ['all', 'budget', 'staff', 'gift']);
  assert.deepEqual(visibleShelves([{ price: 90_000 }], { staff: null, gift: undefined }), []);
});

test('cart reminder summarises lines and counts bottles', () => {
  assert.equal(cartReminderSummary([]), null);
  assert.equal(cartReminderSummary(undefined), null);
  assert.deepEqual(cartReminderSummary([{ name: 'Hennessy VS', quantity: 2 }]), { count: 2, text: 'Hennessy VS' });
  assert.deepEqual(
    cartReminderSummary([{ name: ' Moët ', quantity: 1 }, { name: 'Monin', quantity: 3 }, { name: '' }]),
    { count: 5, text: 'Moët and 2 more' },
  );
});

test('blog post bottles come from its product links, in order, de-duplicated', async () => {
  const { postBottles } = await import('./home-engagement.ts');
  const content = [
    { type: 'p', text: 'Try [**Festa Sweet Red**](/product/festa-sweet-red-wine) or [our guide](/blog/x).', items: [] },
    { type: 'ul', text: '', items: [
      '[Four Cousins Sweet Red](/product/four-cousins-sweet-red) — easy',
      '[Festa again](/product/festa-sweet-red-wine)',
      '[Darling Cellar](/product/darling-cellar-sweet-red/?ref=blog)',
      '[Expression](/product/expression-sweet-red)',
    ] },
    { type: 'image', src: '/product/not-a-link.jpg' },
  ];
  assert.deepEqual(postBottles(content), {
    bottles: [
      { name: 'Festa Sweet Red', slug: 'festa-sweet-red-wine' },
      { name: 'Four Cousins Sweet Red', slug: 'four-cousins-sweet-red' },
      { name: 'Darling Cellar', slug: 'darling-cellar-sweet-red' },
    ],
    total: 4,
  });
  assert.deepEqual(postBottles(null), { bottles: [], total: 0 });
  assert.deepEqual(postBottles([{ type: 'p', text: 'no links' }]), { bottles: [], total: 0 });
});
