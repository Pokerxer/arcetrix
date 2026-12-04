import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ratingOf, abvText, pricePer75cl, sameVolume, tasteList, rowHasData, purchasableOffer, chooseBetweenPrompt, subCategoryName,
} from './compare-helpers.ts';

test('rating reads averageRating first, then legacy fields', () => {
  assert.equal(ratingOf({ averageRating: 4.5 }), 4.5);
  assert.equal(ratingOf({ rating: 0, rate: 3 }), 3);
  assert.equal(ratingOf({}), 0);
});

test('missing ABV is unknown, not non-alcoholic', () => {
  assert.equal(abvText({ abv: 43 }), '43% ABV');
  assert.equal(abvText({}), '—');
  assert.equal(abvText({ abv: null }), '—');
  assert.equal(abvText({ abv: 0 }), 'Non-alcoholic');
  assert.equal(abvText({ isAlcoholic: false }), 'Non-alcoholic');
});

test('price per 75cl normalises bottle sizes', () => {
  assert.equal(pricePer75cl(20_000, 750), 20_000);
  assert.equal(pricePer75cl(30_000, 1500), 15_000);
  assert.equal(pricePer75cl(30_000, null), null);
  assert.equal(pricePer75cl(0, 750), null);
  assert.equal(sameVolume([{ volumeMl: 750 }, { volumeMl: 750 }]), true);
  assert.equal(sameVolume([{ volumeMl: 750 }, { volumeMl: 1000 }]), false);
  assert.equal(sameVolume([{ volumeMl: 750 }, {}]), false);
});

test('taste list uses flavorProfile, falls back to flavor names', () => {
  assert.equal(tasteList({ flavorProfile: ['stone_fruit', 'Honey', 'honey'] }), 'Stone fruit, Honey');
  assert.equal(tasteList({ flavors: [{ name: 'Vanilla' }, 'x'] }), 'Vanilla');
  assert.equal(tasteList({}), '—');
});

test('rows with no data anywhere are hidden', () => {
  assert.equal(rowHasData(['—', '—']), false);
  assert.equal(rowHasData(['—', 'Speyside']), true);
});

test('add to cart picks a vendor that has stock', () => {
  const offers = [
    { _id: 'a', sizes: [{ _id: 's1', size: '75cl', stock: 0 }] },
    { _id: 'b', sizes: [{ _id: 's2', size: '75cl', stock: 0 }, { _id: 's3', size: '1L', stock: 4 }] },
  ];
  const pick = purchasableOffer(offers);
  assert.equal(pick.offer._id, 'b');
  assert.equal(pick.size._id, 's3');
  assert.equal(purchasableOffer([{ _id: 'a', sizes: [{ _id: 's1', stock: 0 }] }]).size._id, 's1');
  assert.equal(purchasableOffer([]), null);
});

test('ask-AI draft lists the compared bottles', () => {
  assert.equal(chooseBetweenPrompt(['A']), '');
  assert.equal(chooseBetweenPrompt(['A', 'B']), 'Help me choose between A and B. Which suits me best, and why?');
  assert.equal(chooseBetweenPrompt(['A', 'B', 'C']), 'Help me choose between A, B and C. Which suits me best, and why?');
});

test('subcategory shows the populated name only', () => {
  assert.equal(subCategoryName({ subCategory: { name: 'Aged 18 Year Scotch' } }), 'Aged 18 Year Scotch');
  assert.equal(subCategoryName({ subCategory: '69d1f3af873b6fbfa3a02605' }), '—');
  assert.equal(subCategoryName({}), '—');
});
