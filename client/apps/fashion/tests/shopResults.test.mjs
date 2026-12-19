import { test } from 'node:test'
import assert from 'node:assert/strict'
import { shopResults, shopUrl, filterOptions } from '../lib/shopResults.ts'
const item = (store, variants, product = 'coat') => ({
  id: product + store,
  product,
  store,
  boutique: store,
  brand: 'Lagos',
  name: 'Silk ' + product,
  category: 'Jackets',
  department: 'Women',
  location: 'Abuja',
  variants: variants.map(([size, colour, price, stock = 1]) => ({
    id: store + size,
    price,
    stock,
    colour,
    size,
  })),
})
const a = item('Line & Form', [
  ['XS', 'Gold', 100, 0],
  ['S', 'Gold', 500],
  ['L', 'Red', 200],
])
const b = item('Ora', [
  ['S', 'Gold', 300],
  ['L', 'Red', 600],
])
const c = item('Muse', [['S', 'Gold', 380]], 'dress')
test('A product is shown once at the lowest eligible price and retains competing boutique offers', () => {
  const results = shopResults([a, b, c], { size: 'S', colour: 'Gold' })
  assert.equal(results.length, 2)
  assert.deepEqual(
    results[0].map((m) => m.offer.store),
    ['Ora', 'Line & Form'],
  )
  assert.equal(results[0][0].variant.price, 300)
  assert.equal(results[0][0].variant.size, 'S')
  assert.equal(shopResults([a, b], { boutique: 'Line & Form' })[0][0].variant.price, 200)
})
test('All filters and price bounds must apply to the same stocked variant', () => {
  for (const q of [
    { size: 'XS' },
    { size: 'S', colour: 'Red' },
    { max: '199' },
    { min: '450', max: '250' },
    { q: 'gold', size: 'L' },
  ])
    assert.equal(shopResults([a, b], q).length, 0)
  assert.equal(shopResults([a, b], { min: '250', max: '300', q: '  GOLD   silk ' })[0][0].offer.store, 'Ora')
  assert.deepEqual(filterOptions([a, b], { colour: 'Gold' }).size, ['S'])
  assert.deepEqual(filterOptions([a, b], { size: 'L' }).colour, ['Red'])
})
test('Sorting follows matching prices and leaves catalogue order unchanged', () => {
  const offers = [a, b, c]
  assert.deepEqual(
    shopResults(offers, { size: 'S', sort: 'high' }).map((r) => r[0].variant.price),
    [380, 300],
  )
  assert.deepEqual(
    shopResults(offers, { size: 'L', sort: 'low' }).map((r) => r[0].offer.id),
    [a.id],
  )
  assert.deepEqual(offers, [a, b, c])
})
test('Links keep the shopping scope, encode values and discard blank or unrelated fields', () => {
  assert.equal(
    shopUrl('/shop/women', { size: 'S', boutique: 'Line & Form', sort: '', foo: 'no' }),
    '/shop/women?size=S&boutique=Line+%26+Form',
  )
  assert.equal(shopUrl('/boutiques/ora', { q: '  ' }), '/boutiques/ora')
})
