import type { Offer, Variant } from './shop'

export type Arrival = { offer: Offer; variant: Variant; from: boolean }

export function sizesFor(offers: Offer[]) {
  const sizes = new Set<string>()
  for (const offer of offers) for (const v of offer.variants) if (v.stock > 0 && v.size) sizes.add(v.size)
  return [...sizes]
}

// Pick the lowest available retail variant after filtering. Preserve catalogue order on ties.
export function curate(offers: Offer[], size: string): Arrival[] {
  const products = new Map<string, Arrival>()
  for (const offer of offers) {
    const variants = offer.variants.filter((v) => v.stock > 0 && (!size || v.size === size))
    if (!variants.length) continue
    const variant = variants.reduce((best, v) => (v.price < best.price ? v : best))
    const previous = products.get(offer.product)
    if (!previous || variant.price < previous.variant.price) {
      products.set(offer.product, { offer, variant, from: variants.some((v) => v.price !== variant.price) })
    }
  }

  // Rotate boutiques so a large collection cannot occupy every visible position.
  const stores = new Map<string, Arrival[]>()
  for (const piece of products.values()) {
    const key = piece.offer.store
    if (!stores.has(key)) stores.set(key, [])
    stores.get(key)!.push(piece)
  }
  const list: Arrival[] = []
  for (let i = 0; list.length < products.size; i++) {
    for (const pieces of stores.values()) {
      if (pieces[i]) list.push(pieces[i])
      if (list.length === 12) return list
    }
  }
  return list
}
