import test from 'node:test'
import assert from 'node:assert/strict'
import { wear, addLines, quote, lookUrl } from '../lib/shop.ts'
const original = { top: 'silk', bottom: 'denim' }
test('changing top preserves bottoms and a dress replaces both', () => {
  assert.deepEqual(wear(original, 'top', 'wine'), { top: 'wine', bottom: 'denim' })
  assert.deepEqual(wear(original, 'dress', 'black'), { dress: 'black' })
})
const a = { offer: 'a', variant: 'm-red', qty: 1, price: 1200 }
const b = { ...a, offer: 'b' }
const c = { ...a, variant: 'm-green' }
test('only identical variants at the same store merge', () => {
  assert.deepEqual(addLines([a, b, c], [a]), [{ ...a, qty: 2 }, b, c])
})
test('checkout rejects price drift, removed offers and unavailable stock', () => {
  const listings = [{ id: 'a', variants: [{ id: 'm-red', stock: 1, price: 1200 }] }]
  assert.equal(quote([a], listings), 1200)
  for (const lines of [[a, a], [{ ...a, qty: 2 }], [b], [{ ...a, price: 10 }], [], [{ ...a, qty: -1 }]])
    assert.throws(() => quote(lines, listings))
})
test('rejects invalid duplicate quantities before combining them', () => {
  assert.throws(() => addLines([], [a, { ...a, qty: -1 }, { ...a, qty: 2 }]))
})

import { profile, scaleFor, fits, modelFor, demoLooks, modelPhoto } from '../lib/models.ts'
test('heights are bounded per profile and scale uniformly to the same floor', () => {
  assert.deepEqual(profile('Female', { size: 'L', height: 168 }), { size: 'L', height: 168 })
  assert.equal(profile('Male', { size: '7Y', height: 220 }).height, 210)
  assert.equal(profile('Kids', { size: 'XL', height: 80 }).size, '7Y')
  assert.equal(profile('Kids', { height: 80 }).height, 90)
  assert.equal(profile('Female', { height: NaN }).height, 170)
  assert.ok(scaleFor(160) < scaleFor(180))
  assert.ok(scaleFor(210) <= 1)
})
test('departments have separate wardrobes and neutral items never default to kids', () => {
  assert.equal(modelFor({ department: 'Men' }), 'Male')
  assert.equal(fits({ department: 'Women' }, 'Male'), false)
  assert.equal(fits({ department: 'Kids' }, 'Female'), false)
  assert.equal(fits({ department: 'Fashion' }, 'Kids'), false)
})
test('every sample outfit and model size resolves to its own local image', () => {
  const paths = new Set()
  for (const model of ['Female', 'Male', 'Kids']) {
    const sizes = model === 'Kids' ? ['4Y', '7Y', '10Y'] : ['S', 'M', 'L', 'XL']
    for (const look of demoLooks(model)) {
      for (const size of sizes) {
        const src = modelPhoto(look, model, size)
        assert.ok(src && !paths.has(src))
        assert.ok(existsSync(new URL('../public' + src, import.meta.url)), src)
        paths.add(src)
      }
    }
  }
  assert.equal(paths.size, 54)
  assert.equal(modelPhoto({ top: 'camp', bottom: 'black' }, 'Male', 'M'), undefined)
})
import { existsSync } from 'node:fs'

test('outfit links always open a dedicated fitting room and encode offer IDs', () => {
  assert.equal(
    lookUrl({ top: 'red & blue', bottom: 'trouser' }),
    '/fitting-room?top=red+%26+blue&bottom=trouser',
  )
  assert.equal(lookUrl({}), '/fitting-room')
})
test('legacy links forward only outfit slots, never catalogue filters or model settings', () => {
  assert.equal(lookUrl({ q: 'shirts', height: '170', size: 'XL' }), '/fitting-room')
  assert.equal(
    lookUrl({ dress: 'smock', coupon: 'secret', redirect: '/', height: '111' }),
    '/fitting-room?dress=smock',
  )
})
