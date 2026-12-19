import './styles.scss'
import { brand } from '../lib/shop'
import { storefront, demo } from '../lib/core'
import { liveLooks } from '../lib/studio'
import { Shop } from '../components/Shop'
export const dynamic = 'force-dynamic'
export const metadata = {
  title: { default: brand, template: '%s · ' + brand },
  description: 'Shop independent boutiques across Nigeria. Style an outfit and shop the look in one bag.',
  robots: { index: !demo, follow: !demo },
}
export default async function Layout({ children }: { children: React.ReactNode }) {
  const offers = await storefront()
  return (
    <html lang="en-NG">
      <body>
        <Shop
          capsules={demo ? [] : liveLooks(offers || [], process.env.FASHION_LOOKS)}
          offers={offers || []}
          demo={demo}
          offline={!offers}
        >
          {children}
        </Shop>
      </body>
    </html>
  )
}
