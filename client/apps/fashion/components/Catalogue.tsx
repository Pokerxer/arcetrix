import Link from 'next/link'
import { ProductCard } from './ProductCard'
import { useState } from 'react'
import { LuHeart, LuPlus, LuArrowUpRight, LuChevronDown } from 'react-icons/lu'
import { type Offer, available, money } from '../lib/shop'
import type { Match, Query } from '../lib/shopResults'
import { useShop } from './useShop'
export function Card({ o, options, query }: { o: Offer; options?: Match[]; query?: Query }) {
  const { inspect, save, saved, choices, update } = useShop()
  const best = options?.[0]
  const variants = best?.variants || o.variants.filter((v) => v.stock > 0)
  const first = best?.variant || available(o)
  const price = best?.variant.price ?? Math.min(...variants.map((v) => v.price))
  const filtered = !!(query?.size || query?.colour || query?.min || query?.max || query?.q)
  const href = '/product/' + o.id + (filtered ? '?variant=' + encodeURIComponent(first.id) : '')
  function select(match?: Match) {
    if (!match || !query?.size) return
    update({ choices: { ...choices, [match.offer.id]: match.variant.id } })
  }
  function quick(match?: Match) {
    select(match)
    inspect(match?.offer.id || o.id, match?.variant.id)
  }
  const colours = [...new Set(variants.map((v) => v.colour).filter(Boolean))]
  return (
    <ProductCard
      offer={o}
      variant={first}
      href={href}
      onOpen={() => select(best)}
      actions={
        <>
          <button aria-label={'Save ' + o.name} aria-pressed={saved.includes(o.id)} onClick={() => save(o.id)}>
            <LuHeart fill={saved.includes(o.id) ? 'currentColor' : 'none'} />
          </button>
          <button aria-label={'Quick view ' + o.name} aria-haspopup="dialog" onClick={() => quick(best)}>
            <LuPlus />
          </button>
        </>
      }
    >
      <Link href={'/boutiques/' + o.store} className="eyebrow">
        {o.boutique}
      </Link>
      <Link className="pieceTitle" href={href} onClick={() => select(best)}>
        {o.name}
      </Link>
      <p>
        {variants.some((v) => v.price !== price) || options?.some((m) => m.variant.price !== price)
          ? 'From '
          : ''}
        {money(price)}
      </p>
      <small>
        {colours.slice(0, 2).join(' · ')}
        {colours.length > 2 ? ' +' + (colours.length - 2) : ''}
        {query?.size ? ' · ' + query.size : ''}
      </small>
      {options && options.length > 1 && (
        <details className="shopCompare">
          <summary>
            Compare {options.length} boutiques <LuChevronDown />
          </summary>
          {options.map((m) => (
            <button key={m.offer.id} onClick={() => quick(m)} aria-haspopup="dialog">
              <span>
                {m.offer.boutique}
                <small>
                  {m.variant.colour} · {m.variant.size}
                </small>
              </span>
              {money(m.variant.price)}
            </button>
          ))}
        </details>
      )}
    </ProductCard>
  )
}
export function Grid({
  title,
  list,
  more,
  results,
  query,
}: {
  title: string
  list: Offer[]
  more?: string
  results?: Match[][]
  query?: Query
}) {
  const [limit, expand] = useState(24)
  return (
    <section className="listing" data-view={query?.view}>
      {title && (
        <div className="heading">
          <h2>{title}</h2>
          {more && (
            <Link className="under" href={more}>
              View all <LuArrowUpRight />
            </Link>
          )}
        </div>
      )}
      <div className="cards">
        {list.slice(0, limit).map((o, index) => (
          <Card key={o.id} o={o} options={results?.[index]} query={query} />
        ))}
      </div>
      {list.length > limit && (
        <button className="outline" onClick={() => expand(limit + 24)}>
          Load more · {list.length - limit} remaining
        </button>
      )}
      {!list.length && (
        <p>
          No pieces here yet.{' '}
          <Link className="under" href="/shop">
            Browse all pieces
          </Link>
        </p>
      )}
    </section>
  )
}
export function Boutiques() {
  const { offers } = useShop()
  const stores = Array.from(new Set(offers.map((o) => o.store)))
  return (
    <section>
      <h2>Independent boutiques</h2>
      <div className="stores">
        {stores.map((s) => {
          const pieces = offers.filter((o) => o.store === s)
          return (
            <Link key={s} href={'/boutiques/' + s}>
              <div>
                {pieces.slice(0, 3).map((o) => (
                  <img key={o.id} src={available(o).image || o.images[0]} loading="lazy" alt={o.name} />
                ))}
              </div>
              <h3>
                {pieces[0].boutique} <LuArrowUpRight />
              </h3>
              <p>
                {pieces[0].location} · {pieces.length} pieces
              </p>
            </Link>
          )
        })}
      </div>
    </section>
  )
}
