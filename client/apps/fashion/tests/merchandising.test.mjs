import { test } from 'node:test'
import assert from 'node:assert/strict'
import { curate, sizesFor } from '../lib/merchandising.ts'
function listing(product, store, variants) {
  return {
    product,
    id: product + store,
    store,
    variants: variants.map(([size, price, stock], index) => ({
      size,
      price,
      stock,
      id: store + index,
      colour: 'Red',
    })),
  }
}
const offers = [
  listing('silk', 'line', [
    ['XS', 800, 0],
    ['M', 1250, 3],
    ['L', 1400, 2],
  ]),
  listing('silk', 'ora', [
    ['M', 1300, 1],
    ['L', 1100, 1],
  ]),
  listing('denim', 'line', [['M', 1900, 2]]),
  listing('shirt', 'line', [['M', 1250, 2]]),
  listing('skirt', 'muse', [['L', 1700, 2]]),
  listing('scarf', 'muse', [['S', 2200, 0]]),
]
test('one offer per product, alternating stores without duplicating offers', () => {
  const list = curate(offers, '')
  assert.deepEqual(
    list.map((x) => x.offer.id),
    ['silkora', 'denimline', 'skirtmuse', 'shirtline'],
  )
  assert.equal(list[0].variant.price, 1100)
  assert.equal(list[0].from, true)
})
test('size filtering uses exact variant, store and retail price, excluding sold-out sizes', () => {
  assert.deepEqual(sizesFor(offers), ['M', 'L'])
  const list = curate(offers, 'M')
  assert.equal(list[0].variant.id, 'line1')
  assert.equal(list[0].variant.price, 1250)
  assert.equal(list[0].offer.id, 'silkline')
  assert.equal(list[0].from, false)
  assert.equal(list.length, 3)
  assert.equal(curate(offers, 'XS').length, 0)
})
test('size filtering occurs before limiting the rail', () => {
  const many = Array.from({ length: 19 }, (_, index) => listing('p' + index, 'line', [['M', 100, 2]]))
  assert.equal(curate(many, '').length, 12)
  assert.equal(curate([...many, ...offers], 'L').length, 2)
})
