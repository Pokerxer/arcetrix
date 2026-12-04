import test from 'node:test';
import assert from 'node:assert/strict';
import { checkoutAttemptKey, finishCheckoutAttempt } from './checkoutAttempt.mjs';
test('checkout retries and reloads retain key until purchase completes', () => {
  const values = new Map(); const storage = { getItem: k => values.get(k), setItem: (k, v) => values.set(k, v), removeItem: k => values.delete(k) };
  const first = checkoutAttemptKey(storage);
  assert.equal(checkoutAttemptKey(storage), first);
  finishCheckoutAttempt(storage);
  assert.notEqual(checkoutAttemptKey(storage), first);
});

test('finishing a payment return preserves a newer checkout attempt', () => {
  const values = new Map();
  const storage = { getItem: k => values.get(k), setItem: (k, v) => values.set(k, v), removeItem: k => values.delete(k) };
  const previous = checkoutAttemptKey(storage);
  finishCheckoutAttempt(storage, previous);
  const current = checkoutAttemptKey(storage);
  finishCheckoutAttempt(storage, previous);
  assert.equal(checkoutAttemptKey(storage), current);
});
