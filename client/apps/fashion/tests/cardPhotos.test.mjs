import { test } from 'node:test'
import assert from 'node:assert/strict'
import { productPhotos } from '../lib/cardPhotos.ts'

const selected = { image: 'ivory.jpg', colour: 'Ivory', stock: 1 }
test('A variant cover keeps the other product photos in order without duplicate slides', () => {
  const offer = {
    images: ['front.jpg', 'ivory.jpg', 'back.jpg', 'front.jpg', 'detail.jpg'],
    variants: [selected],
  }
  assert.deepEqual(productPhotos(offer, selected), ['ivory.jpg', 'front.jpg', 'back.jpg', 'detail.jpg'])
})
test('Only distinct in-stock views in the same colour supplement a product gallery', () => {
  const offer = {
    images: ['front.jpg'],
    variants: [
      selected,
      { ...selected, image: 'side.jpg' },
      { ...selected, colour: 'Black', image: 'black.jpg' },
      { ...selected, stock: 0, image: 'sold.jpg' },
    ],
  }
  assert.deepEqual(productPhotos(offer, selected), ['ivory.jpg', 'front.jpg', 'side.jpg'])
  assert.equal(offer.variants[0], selected)
})
test('Single photos and missing URLs do not produce duplicate or empty slides', () => {
  assert.deepEqual(productPhotos({ images: ['', 'only.jpg', 'only.jpg'], variants: [] }, {}), ['only.jpg'])
  assert.deepEqual(productPhotos({ images: ['/placeholder.svg'], variants: [] }, selected), ['ivory.jpg'])
  assert.deepEqual(productPhotos({ images: [], variants: [] }, {}), ['/placeholder.svg'])
})
