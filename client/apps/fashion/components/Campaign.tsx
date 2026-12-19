import Link from 'next/link'
import { useRef, useState } from 'react'
import { LuArrowDown, LuArrowLeft, LuArrowRight, LuPlus } from 'react-icons/lu'
import { useShop } from './useShop'
import { type Offer, available, money } from '../lib/shop'
import { moveIndex, swipeStep } from '../lib/homeMotion'

type Edit = {
  image: string
  label: string
  title: string[]
  href: string
  action: string
  alt: string
  pins: [string, number, number][]
}
const edits: Edit[] = [
  {
    image: '/studio/editorial.webp',
    label: 'The evening edit',
    title: ['After six', 'in Abuja'],
    href: '/shop?occasion=After+six',
    action: 'Shop the edit',
    alt: 'Oxblood draped top and champagne satin skirt in Abuja at sunset',
    pins: [
      ['wine', 76, 54],
      ['satin', 67, 80],
    ],
  },
  {
    image: '/studio/edit-linen.webp',
    label: 'Menswear',
    title: ['Linen in', 'Lagos'],
    href: '/shop/men',
    action: 'Shop men',
    alt: 'Green camp collar shirt and pleated cream trousers on a coastal terrace',
    pins: [
      ['camp', 78, 45],
      ['linen', 66, 79],
    ],
  },
  {
    image: '/studio/edit-objects.webp',
    label: 'Accessories',
    title: ['Gold &', 'oxblood'],
    href: '/shop/accessories',
    action: 'Shop accessories',
    alt: 'Gold hoops and an oxblood leather mini bag against velvet',
    pins: [
      ['mini', 79, 48],
      ['gold', 59, 71],
    ],
  },
]

function Controls({ index, total, change }: { index: number; total: number; change: (step: number) => void }) {
  return (
    <div className="editControls">
      {total > 1 && (
        <>
          <button aria-label="Previous campaign" onClick={() => change(-1)}>
            <LuArrowLeft />
          </button>
          <span aria-live="polite" aria-atomic="true">
            {String(index + 1).padStart(2, '0')}{' '}
            <i aria-hidden="true">
              <b style={{ width: 100 / total + '%', transform: 'translateX(' + index * 100 + '%)' }} />
            </i>
            <span className="indexTotal"> / {String(total).padStart(2, '0')}</span>
          </span>
          <button aria-label="Next campaign" onClick={() => change(1)}>
            <LuArrowRight />
          </button>
        </>
      )}
    </div>
  )
}
function Editorial({ edit }: { edit: Edit }) {
  const { find, inspect } = useShop()
  return (
    <>
      <div className="campaignPhoto" key={edit.image}>
        <div className="campaignScene">
          <img src={edit.image} fetchPriority="high" alt={edit.alt} draggable={false} />
          {edit.pins.map(([id, x, y]) => {
            const item = find(id)
            return (
              item && (
                <button
                  key={id}
                  type="button"
                  className={'piecePin ' + id}
                  style={{ left: x + '%', top: y + '%' }}
                  aria-haspopup="dialog"
                  aria-label={'View ' + item.name}
                  onClick={() => inspect(id)}
                >
                  <LuPlus />
                  <span>
                    {item.name} · {money(available(item).price)}
                  </span>
                </button>
              )
            )
          })}
        </div>
      </div>
      <div className="campaignText" key={edit.label}>
        <p>{edit.label}</p>
        <h1>
          {edit.title[0]} <br />
          {edit.title[1]}
        </h1>
        <div className="campaignLinks">
          <Link className="primary" href={edit.href}>
            {edit.action}
            <LuArrowRight />
          </Link>
          <Link className="under" href="/shop">
            Shop all
          </Link>
        </div>
      </div>
    </>
  )
}
function FeaturedPiece({ piece }: { piece: Offer }) {
  const { inspect } = useShop()
  const variant = available(piece)
  return (
    <div className="featuredPiece" key={piece.id}>
      <div className="campaignText">
        <Link className="under" href={'/boutiques/' + piece.store}>
          {piece.boutique}
        </Link>
        <h1>{piece.name}</h1>
        <p>
          {variant.colour} · {money(variant.price)}
        </p>
        <div className="campaignLinks">
          <button className="primary" onClick={() => inspect(piece.id)}>
            Quick view <LuPlus />
          </button>
          <Link className="under" href="/shop">
            Shop all
          </Link>
        </div>
      </div>
      <Link href={'/product/' + piece.id}>
        <img fetchPriority="high" alt={piece.name} src={variant.image || piece.images[0]} />
      </Link>
    </div>
  )
}

export function Campaign({ pieces }: { pieces: Offer[] }) {
  const { demo } = useShop()
  const [current, set] = useState(0)
  const total = demo ? edits.length : Math.min(3, pieces.length)
  const index = current % total
  const start = useRef<{ x: number; y: number } | null>(null)
  function change(step: number) {
    set((i) => moveIndex(i, step, total))
  }
  return (
    <section
      className={'heroFrame ' + (demo ? 'campaign' : 'shopCampaign')}
      aria-label="Featured collections"
      aria-roledescription="carousel"
      onTouchStart={(e) => {
        const t = e.touches[0]
        start.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null
      }}
      onTouchCancel={() => {
        start.current = null
      }}
      onTouchEnd={(e) => {
        if (!start.current) return
        const t = e.changedTouches[0]
        const step = swipeStep(t.clientX - start.current.x, t.clientY - start.current.y)
        start.current = null
        if (step) change(step)
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault()
          change(e.key === 'ArrowRight' ? 1 : -1)
          const control = e.key === 'ArrowLeft' ? 'first' : 'last'
          e.currentTarget
            .querySelector<HTMLButtonElement>('.editControls button:' + control + '-child')
            ?.focus({ preventScroll: true })
        }
      }}
    >
      {demo ? <Editorial edit={edits[index]} /> : <FeaturedPiece piece={pieces[index]} />}
      <div className="campaignFoot">
        <Controls index={index} total={total} change={change} />
        <button
          className="skipEdit"
          onClick={() => {
            const title = document.getElementById('arrivalTitle')
            title?.setAttribute('tabindex', '-1')
            title?.focus({ preventScroll: true })
            title
              ?.closest('section')
              ?.scrollIntoView?.({
                behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
                  ? 'instant'
                  : 'smooth',
              })
          }}
        >
          New in <LuArrowDown />
        </button>
      </div>
    </section>
  )
}
