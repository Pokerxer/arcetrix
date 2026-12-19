import Link from 'next/link'
import { LuArrowUpRight, LuChevronRight, LuShirt } from 'react-icons/lu'
import { departments } from '../lib/departments'
import type { Offer } from '../lib/shop'
import { useShop } from './useShop'

export function ShopIntro({
  group,
  store,
  base,
  search,
}: {
  group: string
  store?: string
  base: Offer[]
  search?: string
}) {
  const { offers, demo } = useShop()
  const boutique = store ? base[0] : undefined
  const title = store
    ? boutique?.boutique || 'Boutique unavailable'
    : search
      ? 'Search results'
      : group
        ? group[0].toUpperCase() + group.slice(1).replace('-', ' ')
        : 'Shop all'
  const portraits = store || search ? [] : departments(offers, demo).filter((d) => d.src)
  return (
    <div className={'shopIntro' + (portraits.length ? '' : ' shopCompact')}>
      <div className="shopHeading">
        <div className="shopPath">
          <Link href="/">Home</Link>
          <LuChevronRight />
          {store ? (
            <Link href="/boutiques">Boutiques</Link>
          ) : group || search ? (
            <Link href="/shop">Shop all</Link>
          ) : (
            <span>Shop</span>
          )}
          {group && search && (
            <>
              <LuChevronRight />
              <Link href={'/shop/' + group}>{group.replace('-', ' ')}</Link>
            </>
          )}
        </div>
        <h1>
          {boutique?.logo && <img className="storeLogo" src={boutique.logo} alt="" />}
          {title}
        </h1>
        {boutique ? (
          <div className="shopLocation">
            {boutique.location} ·{' '}
            <Link className="under" href="/help">
              Delivery & returns
            </Link>
          </div>
        ) : (
          <Link className="shopRoom" href="/fitting-room">
            <LuShirt /> Fitting Room <LuArrowUpRight />
          </Link>
        )}
      </div>
      {portraits.length > 0 && (
        <div className="shopPortraits" role="group" aria-label="Shop by department">
          {portraits.map((d) => (
            <Link key={d.href} href={d.href} aria-current={d.href === '/shop/' + group ? 'page' : undefined}>
              <img className={demo ? 'shopEditorial' : ''} src={d.src} alt="" />
              <span>
                {d.name}
                <LuArrowUpRight aria-hidden />
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
