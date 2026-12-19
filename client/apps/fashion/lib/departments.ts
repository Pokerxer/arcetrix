import type { Offer } from './shop'

type Portrait = {
  name: string
  markers: [id: string, x: number, y: number][]
}

// Percentages in the original 4:5 editorial photos, never applied to tenant images.
const portraits: Portrait[] = [
  {
    name: 'Women',
    markers: [
      ['ivory', 62, 39],
      ['black', 42, 65],
    ],
  },
  {
    name: 'Men',
    markers: [
      ['camp', 61, 42],
      ['linen', 45, 74],
    ],
  },
  {
    name: 'Kids',
    markers: [
      ['stripe', 27, 43],
      ['smock', 71, 54],
    ],
  },
]

function topCategories(products: Iterable<Offer>) {
  const counts = new Map<string, number>()
  for (const { category } of products) {
    if (category?.trim()) counts.set(category, (counts.get(category) ?? 0) + 1)
  }
  return [...counts]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name]) => name)
}

function photo(offer: Offer) {
  return offer.variants.find((v) => v.stock > 0)?.image || offer.images[0]
}

export function departments(offers: Offer[], demo: boolean) {
  return portraits.flatMap(({ name, markers }) => {
    const stock = offers.filter((o) => o.department === name && o.variants.some((v) => v.stock > 0))
    if (!stock.length) return []
    const products = new Map(stock.map((o) => [o.product, o]))
    const key = name.toLowerCase()
    const featured = demo ? undefined : stock.find(photo)
    const pins = demo
      ? markers.flatMap(([id, x, y]) => {
          const offer = stock.find((o) => o.id === id)
          return offer ? [{ offer, x, y }] : []
        })
      : []
    return [
      {
        name,
        href: '/shop/' + key,
        count: products.size,
        categories: topCategories(products.values()),
        src: demo ? '/studio/edit-' + key + '.webp' : featured && photo(featured),
        featured,
        pins,
      },
    ]
  })
}

export type Department = ReturnType<typeof departments>[number]
