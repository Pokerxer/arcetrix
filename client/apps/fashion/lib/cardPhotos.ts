import type { Offer, Variant } from './shop'

export function productPhotos(offer: Offer, selected: Variant) {
  const sameColour = offer.variants.filter((v) => v.stock > 0 && v.colour === selected.colour)
  const sources = [selected.image, ...offer.images, ...sameColour.map((v) => v.image)]
  const unique = new Set<string>()
  for (const src of sources) {
    if (src?.trim() && src !== '/placeholder.svg') unique.add(src)
  }
  return unique.size ? [...unique] : ['/placeholder.svg']
}
