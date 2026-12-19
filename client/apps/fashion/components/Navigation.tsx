import Link from 'next/link'
import { useShop } from './useShop'
import type { Offer } from '../lib/shop'
export function matches(o: Offer, group: string) {
  if (group === 'accessories') return ['bag', 'jewellery'].includes(o.slot)
  if (group === 'shoes') return o.slot === 'shoes'
  return !group || group === 'new-in' || o.department.toLowerCase() === group
}
export function Nav() {
  const { offers, open } = useShop()
  return (
    <>
      {['New In', 'Women', 'Men', 'Kids', 'Shoes', 'Accessories', 'Boutiques'].map((s) => {
        const group = s.toLowerCase().replace(' ', '-')
        const stores = group === 'boutiques'
        const href = stores ? '/boutiques' : '/shop/' + group
        const list = stores ? offers : offers.filter((o) => matches(o, group))
        if (!list.length) return null
        const categories = Array.from(new Set(list.map((o) => (stores ? o.store : o.category))))
        return (
          <div className="department" key={s}>
            <Link onClick={() => open('')} href={href}>
              {s}
            </Link>
            <div className="mega">
              <div>
                <small className="eyebrow">Explore {s}</small>
                {categories.map((key) => (
                  <Link
                    key={key}
                    href={stores ? '/boutiques/' + key : href + '?category=' + encodeURIComponent(key)}
                  >
                    {stores ? list.find((o) => o.store === key)?.boutique : key}
                  </Link>
                ))}
                <Link href={href}>View all →</Link>
              </div>
              {list.slice(0, 3).map((o) => (
                <Link key={o.id} href={'/product/' + o.id}>
                  <img src={o.images[0]} alt="" loading="lazy" />
                  {o.name}
                </Link>
              ))}
            </div>
          </div>
        )
      })}
    </>
  )
}
