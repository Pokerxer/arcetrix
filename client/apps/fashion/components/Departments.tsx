import Link from 'next/link'
import { useMemo, useRef, useState } from 'react'
import { LuArrowUpRight, LuPlus } from 'react-icons/lu'
import { departments, type Department } from '../lib/departments'
import { available, money } from '../lib/shop'
import { useShop } from './useShop'

function DepartmentCard({ card }: { card: Department }) {
  const { inspect, demo } = useShop()
  const { name, href, src, pins, categories, featured, count } = card
  return (
    <div className="departmentCard">
      <div className="deptShot">
        <div className={demo ? 'deptScene' : 'deptStill'}>
          {src && <img loading="lazy" src={src} alt={featured?.name || ''} width="850" height="1062" />}
          {pins.map(({ offer, x, y }) => (
            <button
              key={offer.id}
              type="button"
              className="deptPin"
              aria-haspopup="dialog"
              aria-label={'Quick view ' + offer.name + ', ' + money(available(offer).price)}
              onClick={() => inspect(offer.id)}
              style={{ left: x + '%', top: y + '%' }}
            >
              <LuPlus aria-hidden />
              <span aria-hidden style={x > 50 ? { right: 0 } : { left: 0 }}>
                {offer.name}
                <strong>{money(available(offer).price)}</strong>
              </span>
            </button>
          ))}
        </div>
        <Link
          href={href}
          className="deptCover"
          aria-label={'Shop ' + name + ', ' + count + (count === 1 ? ' style' : ' styles')}
        >
          <div>
            <span>
              {count} {count === 1 ? 'style' : 'styles'}
            </span>
            <h3>{name}</h3>
          </div>
          <LuArrowUpRight aria-hidden />
        </Link>
        {featured && (
          <button
            type="button"
            className="deptQuick"
            aria-haspopup="dialog"
            aria-label={'Quick view ' + featured.name}
            onClick={() => inspect(featured.id)}
          >
            <LuPlus aria-hidden /> Quick view
          </button>
        )}
      </div>
      <div className="deptLinks">
        {categories.map((category) => (
          <Link
            key={category}
            href={href + '?category=' + encodeURIComponent(category)}
            aria-label={name + ' · ' + category}
          >
            {category}
          </Link>
        ))}
      </div>
    </div>
  )
}

export function Departments() {
  const { offers, demo } = useShop()
  const cards = useMemo(() => departments(offers, demo), [offers, demo])
  const strip = useRef<HTMLDivElement>(null)
  const [current, select] = useState(0)
  if (!cards.length) return null

  function show(index: number) {
    const rail = strip.current
    const card = rail?.children.item(index)
    if (!rail || !(card instanceof HTMLElement)) return
    rail.scrollTo({
      left: card.offsetLeft,
      behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
  }
  return (
    <section className="departments" aria-labelledby="departments-title">
      <div className="deptHeading">
        <h2 id="departments-title">Shop by department</h2>
        <Link href="/shop">
          Shop all <LuArrowUpRight aria-hidden />
        </Link>
      </div>
      {cards.length > 1 && (
        <div className="deptTabs" role="group" aria-label="Show department">
          {cards.map(({ name }, i) => (
            <button
              key={name}
              type="button"
              aria-pressed={current === i}
              aria-controls="department-rail"
              onClick={() => show(i)}
            >
              {name}
            </button>
          ))}
        </div>
      )}
      <div
        className="deptStrip"
        ref={strip}
        id="department-rail"
        onScroll={({ currentTarget: rail }) => {
          const step = rail.children[1] instanceof HTMLElement ? rail.children[1].offsetLeft : 0
          if (step) select(Math.max(0, Math.min(cards.length - 1, Math.round(rail.scrollLeft / step))))
        }}
      >
        {cards.map((card) => (
          <DepartmentCard key={card.name} card={card} />
        ))}
      </div>
    </section>
  )
}
