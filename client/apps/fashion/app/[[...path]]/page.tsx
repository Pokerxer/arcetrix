import { Route } from '../../components/Route'
import { notFound, redirect } from 'next/navigation'
import { storefront, demo } from '../../lib/core'
import { lookUrl, type Offer } from '../../lib/shop'
type Props = { params: Promise<{ path?: string[] }>; searchParams: Promise<Record<string, string | string[]>> }
const titles: Record<string, string> = {
  'fitting-room': 'Fitting Room',
  shop: 'Shop all',
  saved: 'Saved pieces',
  bag: 'Shopping bag',
  account: 'Your account',
  checkout: 'Checkout',
  payment: 'Check payment',
  help: 'Delivery & returns',
  track: 'Track order',
  orders: 'Orders',
  boutiques: 'Boutiques',
}
const origin = process.env.FASHION_ORIGIN
async function resolvePage(path: string[]) {
  const [section, id] = path
  if (!section) return { title: 'Shop independent fashion boutiques' }
  if (path.length > 2 || !['shop', 'boutiques', 'product', ...Object.keys(titles)].includes(section)) notFound()
  if ((section === 'payment' && id !== 'verify') || (section === 'product' && !id)) notFound()
  if (id && !['shop', 'payment', 'product', 'boutiques'].includes(section)) notFound()
  if (section === 'shop' && id && !['new-in', 'women', 'men', 'kids', 'shoes', 'accessories'].includes(id))
    notFound()
  if (id && (section === 'product' || section === 'boutiques')) {
    const entries = await storefront()
    const offer = entries?.find((o) => (section === 'product' ? o.id === id : o.store === id))
    if (entries && !offer) notFound()
    if (offer && section === 'product') return { title: offer.name + ' · ' + offer.boutique, offer }
    return { title: offer?.boutique || 'Boutiques' }
  }
  return {
    title:
      section === 'shop' && id
        ? id.replace('-', ' ').replace(/\b\w/g, (c) => c.toUpperCase())
        : titles[section],
  }
}
export async function generateMetadata({ params }: Props) {
  const { path = [] } = await params
  const { title, offer } = await resolvePage(path)
  const index = !demo && (!path.length || ['shop', 'boutiques', 'product', 'help'].includes(path[0]))
  return {
    title,
    robots: { index, follow: index },
    description: offer?.description?.slice(0, 158) || undefined,
    alternates: index && origin ? { canonical: origin + '/' + path.join('/') } : undefined,
  }
}
function ProductData({ offer }: { offer: Offer }) {
  const product = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: offer.name,
    description: offer.description,
    image: offer.images.filter((url) => url.startsWith('https://')),
    brand: { '@type': 'Brand', name: offer.brand },
    offers: offer.variants.map((v) => ({
      '@type': 'Offer',
      sku: v.id,
      price: v.price,
      priceCurrency: 'NGN',
      availability: 'https://schema.org/' + (v.stock ? 'InStock' : 'OutOfStock'),
      seller: { '@type': 'Organization', name: offer.boutique },
    })),
  }
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(product).replace(/</g, '\\u003c') }}
    />
  )
}
export default async function Page({ params, searchParams }: Props) {
  const { path = [] } = await params
  const { offer } = await resolvePage(path)
  const query = Object.fromEntries(
    Object.entries(await searchParams).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]),
  )
  if (!path.length) {
    const legacy = lookUrl(query)
    if (legacy.includes('?')) redirect(legacy)
  }
  return (
    <>
      {offer && !demo && <ProductData offer={offer} />}
      <Route path={path} query={query} />
    </>
  )
}
