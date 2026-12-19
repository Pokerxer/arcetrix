import type { Offer, Variant } from './shop'
export type Query = Record<string, string>
export const labels = {
  category: 'Category',
  size: 'Size',
  colour: 'Colour',
  brand: 'Brand',
  boutique: 'Boutique',
  occasion: 'Occasion',
  location: 'Location',
  min: 'From',
  max: 'Up to',
  q: 'Search',
}
export type Match = { offer: Offer; variant: Variant; variants: Variant[] }
const fields = ['category', 'brand', 'boutique', 'occasion', 'location'] as const

export function shopUrl(base: string, query: Query) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if ((Object.hasOwn(labels, key) || key === 'sort' || key === 'view') && value?.trim())
      params.set(key, value.trim())
  }
  return params.size ? base + '?' + params : base
}

function matching(offer: Offer, q: Query) {
  if (fields.some((field) => q[field] && offer[field] !== q[field])) return []
  const words = (q.q || '').toLowerCase().trim().split(/\s+/).filter(Boolean)
  const description = [
    offer.name,
    offer.category,
    offer.department,
    offer.boutique,
    offer.occasion,
    offer.brand,
    offer.location,
    offer.fabric,
  ]
    .join(' ')
    .toLowerCase()
  return offer.variants.filter(
    (v) =>
      v.stock > 0 &&
      (!q.size || q.size === v.size) &&
      (!q.colour || q.colour === v.colour) &&
      (!q.min || v.price >= Number(q.min)) &&
      (!q.max || v.price <= Number(q.max)) &&
      words.every((word) => description.includes(word) || v.colour.toLowerCase().includes(word)),
  )
}

export function shopResults(offers: Offer[], q: Query) {
  const products = new Map<string, Match[]>()
  for (const offer of offers) {
    const variants = matching(offer, q)
    if (!variants.length) continue
    const variant = variants.reduce((best, v) => (v.price < best.price ? v : best))
    const matches = products.get(offer.product) || []
    matches.push({ offer, variant, variants })
    products.set(offer.product, matches)
  }
  const list = Array.from(products.values(), (matches) =>
    matches.sort((a, b) => a.variant.price - b.variant.price),
  )
  if (q.sort === 'low' || q.sort === 'high')
    list.sort((a, b) => (a[0].variant.price - b[0].variant.price) * (q.sort === 'low' ? 1 : -1))
  return list
}

export function filterOptions(offers: Offer[], q: Query) {
  const values = (key: (typeof fields)[number] | 'size' | 'colour') => {
    const others = { ...q, [key]: '' }
    const choices = new Set<string>()
    for (const offer of offers) {
      const variants = matching(offer, others)
      if (!variants.length) continue
      if (key === 'colour' || key === 'size')
        variants.forEach((v) => {
          if (v[key]) choices.add(v[key])
        })
      else if (offer[key]) choices.add(offer[key]!)
    }
    if (q[key]) choices.add(q[key])
    return key === 'size' ? [...choices] : [...choices].sort()
  }
  return {
    category: values('category'),
    size: values('size'),
    colour: values('colour'),
    brand: values('brand'),
    boutique: values('boutique'),
    occasion: values('occasion'),
    location: values('location'),
  }
}
