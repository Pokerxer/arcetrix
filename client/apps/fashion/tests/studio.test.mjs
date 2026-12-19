import { registerHooks } from 'node:module'
import { test } from 'node:test'
import assert from 'node:assert/strict'

// Node's TypeScript loader requires the file extensions that Next resolves implicitly.
const hooks = registerHooks({
  resolve(id, context, resolve) {
    if (['./models', './shop', './samplePiece'].includes(id)) return resolve(id + '.ts', context)
    return resolve(id, context)
  },
})
const { liveLooks, photo, wardrobe } = await import('../lib/studio.ts')
const { samples } = await import('../lib/sample.ts')
hooks.deregister()

test('live photography only matches the selected profile, outfit and colour', () => {
  const shirt = samples.find((o) => o.id === 'camp')
  const listings = samples.map((o) =>
    o === shirt ? { ...o, variants: [...o.variants, { ...o.variants[0], id: 'navy', colour: 'Navy' }] } : o,
  )
  const capsule = {
    image: 'https://assets.example/male.webp',
    pieces: [
      { offer: 'camp', colour: 'Forest' },
      { offer: 'linen', colour: 'Cream' },
    ],
  }
  const entries = liveLooks(
    listings,
    JSON.stringify([capsule, { ...capsule, model: 'Kids' }, { ...capsule, model: 'Male', size: '7Y' }]),
  )
  assert.equal(entries.length, 1)
  const lookup = (model, size, choices = {}) =>
    photo({ top: 'camp', bottom: 'linen' }, listings, choices, entries, false, model, size)
  assert.equal(lookup('Male', 'M'), capsule.image)
  assert.equal(lookup('Male', 'XL'), undefined)
  assert.equal(lookup('Female', 'M'), undefined)
  assert.equal(lookup('Male', 'M', { camp: 'navy' }), undefined)
  assert.equal(lookup('Kids', '7Y'), undefined)
})
test('live kids dress is matched only to an approved kids model size', () => {
  const capsule = {
    model: 'Kids',
    size: '4Y',
    image: 'https://assets.example/kids.webp',
    pieces: [{ offer: 'smock', colour: 'Rose' }],
  }
  const entries = liveLooks(samples, JSON.stringify([capsule]))
  const room = wardrobe(samples, entries, false)
  const look = room.initial('Kids', '4Y')
  assert.deepEqual(look, { dress: 'smock' })
  assert.equal(photo(look, samples, {}, entries, false, 'Kids', '4Y'), capsule.image)
  assert.equal(photo(look, samples, {}, entries, false, 'Kids', '7Y'), undefined)
})
test('a restored look cannot put adult pieces on the kids model', () => {
  const room = wardrobe(samples, [], true)
  const mixed = { top: 'stripe', bottom: 'black', shoes: 'pumps' }
  assert.equal(room.identify(mixed, 'Female'), 'Kids')
  assert.deepEqual(room.complete(room.matching(mixed, 'Kids'), 'Kids'), { top: 'stripe', bottom: 'chinos' })
  assert.deepEqual(
    room.change(
      { dress: 'smock' },
      'Kids',
      samples.find((o) => o.id === 'stripe'),
    ),
    { top: 'stripe', bottom: 'chinos' },
  )
})
