import { test } from 'node:test'
import assert from 'node:assert/strict'
import { departments } from '../lib/departments.ts'

function offer(id, department, category, stock = 1) {
  return { id, product: id, department, category, images: [id + '.webp'], variants: [{ stock, price: 5000 }] }
}
test('Only populated departments and categories appear, with one count per product across boutiques', () => {
  const shirt = offer('shirt', 'Men', 'Shirts')
  const items = [
    offer('unisex', 'Fashion', 'Bags'),
    shirt,
    { ...shirt, id: 'another' },
    offer('heels', 'Women', 'Shoes', 0),
    offer('belt', 'Men', 'Belts', 0),
    offer('tee', 'Kids', 'Tops'),
  ]
  const cards = departments(items, false)
  assert.deepEqual(
    cards.map((c) => c.name),
    ['Men', 'Kids'],
  )
  assert.equal(cards[0].count, 1)
  assert.deepEqual(cards[0].categories, ['Shirts'])
  assert.deepEqual(departments([], true), [])
})
test('Shortcuts favour well-stocked categories by distinct product count, without duplicating a category', () => {
  const items = ['Skirts', 'Bags', 'Tops', 'Dresses', 'Tops', 'Dresses', 'Tops'].map((category, i) =>
    offer(String(i), 'Women', category),
  )
  assert.deepEqual(departments(items, false)[0].categories, ['Tops', 'Dresses', 'Skirts'])
})
test('Sample pins match the exact garment, department and availability', () => {
  const items = [
    offer('ivory', 'Women', 'Tops'),
    offer('black', 'Women', 'Trousers', 0),
    offer('camp', 'Women', 'Shirts'),
  ]
  const [card] = departments(items, true)
  assert.equal(card.src, '/studio/edit-women.webp')
  assert.deepEqual(
    card.pins.map((pin) => pin.offer.id),
    ['ivory'],
  )
})
test('Live cards use the available variant photo, even when a live offer shares a sample id', () => {
  const item = offer('ivory', 'Women', 'Tops')
  item.variants = [
    { stock: 0, image: 'sold.webp' },
    { stock: 1, image: 'actual.webp' },
  ]
  const [card] = departments([item], false)
  assert.equal(card.src, 'actual.webp')
  assert.equal(card.featured, item)
  assert.deepEqual(card.pins, [])
})
