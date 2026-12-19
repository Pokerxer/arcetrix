'use client'

import Link from 'next/link'
import { ProductCard } from './ProductCard'
import { useEffect, useMemo, useRef, useState } from 'react'
import { LuArrowLeft, LuArrowRight, LuArrowUpRight, LuHeart, LuPlus } from 'react-icons/lu'
import { money } from '../lib/shop'
import { curate, sizesFor, type Arrival } from '../lib/merchandising'
import { matches } from './Navigation'
import { useShop } from './useShop'

function ArrivalCard({ piece, size }: { piece: Arrival; size: string }) {
  const { choices, update, inspect, save, saved } = useShop()
  const { offer, variant, from } = piece
  const href = '/product/' + offer.id
  const favourite = saved.includes(offer.id)
  const openSize = () => {
    if (!size) return
    const selected = offer.variants.find((v) => v.id === choices[offer.id] && v.stock > 0 && v.size === size)
    if (!selected) update({ choices: { ...choices, [offer.id]: variant.id } })
  }
  return (
    <ProductCard
      key={offer.id + ':' + variant.id}
      offer={offer}
      variant={variant}
      arrival
      onOpen={openSize}
      actions={
        <>
          <button
            className="arrivalSave"
            aria-label={'Save ' + offer.name}
            aria-pressed={favourite}
            onClick={() => save(offer.id)}
          >
            <LuHeart fill={favourite ? 'currentColor' : 'none'} />
          </button>
          <button
            className="arrivalQuick"
            aria-label={'Quick view ' + offer.name}
            aria-haspopup="dialog"
            onClick={() => {
              openSize()
              inspect(offer.id)
            }}
          >
            <LuPlus /> Quick view
          </button>
        </>
      }
    >
      <Link className="arrivalStore" href={'/boutiques/' + offer.store}>
        {offer.boutique}
      </Link>
      <Link className="arrivalName" href={href} onClick={openSize}>
        {offer.name}
      </Link>
      <p>
        {from ? 'From ' : ''}
        {money(variant.price)} <small>{size || variant.colour}</small>
      </p>
    </ProductCard>
  )
}

function Shelf({ items, size }: { items: Arrival[]; size: string }) {
  const rail = useRef<HTMLDivElement>(null)
  const [ends, setEnds] = useState({ start: true, end: true })
  useEffect(() => {
    const el = rail.current!
    function measure() {
      const start = el.scrollLeft <= 2
      const end = el.scrollWidth - el.clientWidth - el.scrollLeft <= 2
      setEnds((prev) => (prev.start === start && prev.end === end ? prev : { start, end }))
    }
    measure()
    el.addEventListener('scroll', measure, { passive: true })
    window.addEventListener('resize', measure)
    return () => {
      el.removeEventListener('scroll', measure)
      window.removeEventListener('resize', measure)
    }
  }, [items.length])
  function step(direction: number) {
    const el = rail.current!
    const distance = el.children[1]?.getBoundingClientRect().x - el.children[0]?.getBoundingClientRect().x
    if (distance > 0)
      el.scrollBy({ left: direction * distance * Math.max(1, Math.floor((el.clientWidth + 2) / distance)) })
  }
  return (
    <>
      <div
        className="arrivalRail"
        id="arrivalRail"
        tabIndex={0}
        ref={rail}
        role="region"
        aria-label="New arrivals"
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return
          e.preventDefault()
          step(e.key === 'ArrowLeft' ? -1 : 1)
        }}
      >
        {items.map((piece) => (
          <ArrivalCard key={piece.offer.product} piece={piece} size={size} />
        ))}
      </div>
      {!(ends.start && ends.end) && (
        <div className="arrivalControls">
          <button
            aria-label="Previous arrivals"
            aria-controls="arrivalRail"
            disabled={ends.start}
            onClick={() => step(-1)}
          >
            <LuArrowLeft />
          </button>
          <button
            aria-label="Next arrivals"
            aria-controls="arrivalRail"
            disabled={ends.end}
            onClick={() => step(1)}
          >
            <LuArrowRight />
          </button>
        </div>
      )}
    </>
  )
}

export function Arrivals() {
  const { offers, demo } = useShop()
  const storage = 'af:arrivals:' + (demo ? 'demo' : 'core')
  const [group, filter] = useState('')
  const [size, setSize] = useState('')
  const pieces = useMemo(() => {
    const active = offers.filter((o) => o.variants.some((v) => v.stock > 0))
    if (!demo) return active
    const picks = ['ivory', 'mini', 'camp', 'smock'].flatMap((id) => active.find((o) => o.id === id) || [])
    return [...picks, ...active.filter((o) => !picks.includes(o))]
  }, [demo, offers])
  const groups = useMemo(
    () => ['', 'women', 'men', 'kids', 'shoes', 'accessories'].filter((g) => pieces.some((o) => matches(o, g))),
    [pieces],
  )
  useEffect(() => {
    try {
      const stored = JSON.parse(sessionStorage.getItem(storage) || '{}')
      const restored = groups.includes(stored.group) ? stored.group : ''
      const available = sizesFor(pieces.filter((o) => matches(o, restored)))
      filter(restored)
      setSize(available.includes(stored.size) ? stored.size : '')
    } catch {
      /* Browsing still works with storage blocked. */
    }
  }, [pieces, groups, storage])
  function select(nextGroup: string, nextSize: string) {
    filter(nextGroup)
    setSize(nextSize)
    try {
      sessionStorage.setItem(storage, JSON.stringify({ group: nextGroup, size: nextSize }))
    } catch {}
  }
  const department = useMemo(() => pieces.filter((o) => matches(o, group)), [pieces, group])
  const sizes = useMemo(() => sizesFor(department), [department])
  const items = useMemo(() => curate(department, size), [department, size])
  if (!pieces.length) return null
  return (
    <section className="arrivals" aria-labelledby="arrivalTitle">
      <div className="arrivalHeader">
        <h2 id="arrivalTitle">New in</h2>
        <div role="group" aria-label="Filter new arrivals" className="arrivalTabs">
          {groups.map((g) => (
            <button
              key={g}
              aria-pressed={g === group}
              onClick={() => {
                if (group !== g) select(g, '')
              }}
            >
              {g ? g[0].toUpperCase() + g.slice(1) : 'All'}
            </button>
          ))}
        </div>
        {!!sizes.length && (
          <select aria-label="Filter by size" value={size} onChange={(e) => select(group, e.target.value)}>
            <option value="">All sizes</option>
            {sizes.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        )}
        <Link
          className="under"
          href={'/shop/' + (group || 'new-in') + (size ? '?size=' + encodeURIComponent(size) : '')}
        >
          View all <LuArrowUpRight />
        </Link>
      </div>
      <span className="arrivalStatus" role="status">
        {items.length} arrivals shown {size && 'in size ' + size}
      </span>
      <Shelf key={group + ':' + size} items={items} size={size} />
    </section>
  )
}
