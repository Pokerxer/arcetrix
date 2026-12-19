import { test } from 'node:test';
import assert from 'node:assert/strict';
import { translate, BY_LANG } from './translate.ts';
import { en } from './messages.ts';

test('Italian and German strings, English fallback', () => {
  assert.equal(translate('en', 'cart.title'), 'Shopping Cart');
  assert.equal(translate('it', 'cart.title'), 'Carrello');
  assert.equal(translate('de', 'header.cart'), 'Warenkorb');
});

test('placeholders are filled; unknown placeholders stay visible', () => {
  assert.equal(translate('en', 'ageGate.yes', { age: 18 }), 'Yes, I am 18 or older');
  assert.equal(translate('it', 'market.shoppingIn', { country: 'Milano' }), 'Stai acquistando in: Milano.');
  assert.equal(translate('en', 'ageGate.yes'), 'Yes, I am {age} or older');
});

test('every translation key exists in English and keeps the same placeholders', () => {
  for (const lang of ['it', 'de']) {
    for (const [key, value] of Object.entries(BY_LANG[lang])) {
      assert.ok(key in en, `${lang}: ${key} is not an English key`);
      const holes = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join();
      assert.equal(holes(value), holes(en[key]), `${lang}: ${key} placeholders`);
    }
  }
});

test('Italian and German cover every English key on the shopping path', () => {
  for (const lang of ['it', 'de']) {
    const missing = Object.keys(en).filter((k) => !(k in BY_LANG[lang]));
    assert.deepEqual(missing, [], `${lang} missing`);
  }
});
