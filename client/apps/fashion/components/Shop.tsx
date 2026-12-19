'use client'
import { useEffect, useState, useRef, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import Link from 'next/link'
import { LuHeart, LuSearch, LuUserRound, LuShoppingBag, LuMenu, LuX } from 'react-icons/lu'
import { brand, type Offer } from '../lib/shop'
import { Nav } from './Navigation'
import type { Capsule } from '../lib/studio'
import { Bag } from './Bag'
import { Product, Review } from './Purchase'
import { useShop, useStore, Store } from './useShop'
function Search() {
  const { offers, open } = useShop()
  const [q, set] = useState('')
  return (
    <>
      <form action="/shop" onSubmit={() => open('')}>
        <input
          autoFocus
          name="q"
          placeholder="Search products or boutiques"
          value={q}
          onChange={(e) => set(e.target.value)}
        />
      </form>
      <p className="eyebrow">{q ? 'Matching pieces' : 'New in'}</p>
      {offers
        .filter((o) => (o.name + ' ' + o.category + ' ' + o.boutique).toLowerCase().includes(q.toLowerCase()))
        .slice(0, 6)
        .map((o) => (
          <Link key={o.id} onClick={() => open('')} className="line" href={'/product/' + o.id}>
            <img src={o.images[0]} alt="" />
            {o.name}
          </Link>
        ))}
      <Link href={'/shop?q=' + encodeURIComponent(q)} onClick={() => open('')} className="primary">
        View all results
      </Link>
    </>
  )
}
function Drawer() {
  const { panel, open, find, preview } = useShop()
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = dialog.current!
    const trigger = document.activeElement
    const previous = document.body.style.overflow
    d.showModal()
    document.body.style.overflow = 'hidden'
    return () => {
      d.close()
      document.body.style.overflow = previous
      if (trigger instanceof HTMLElement && trigger.isConnected && !document.querySelector('dialog[open]')) {
        trigger.focus({ preventScroll: true })
      }
    }
  }, [])
  const item = panel.startsWith('product:') ? find(panel.slice(8)) : undefined
  return (
    <dialog
      aria-label={item?.name || panel}
      ref={dialog}
      onCancel={() => open('')}
      onClick={(e) => {
        if (e.target === dialog.current) open('')
      }}
    >
      <div className="sheet">
        <div className="sheetTitle">
          <span>
            {item?.category ||
              { bag: 'Shopping bag', review: 'Shop the look', menu: brand, search: 'Search' }[panel]}
          </span>
          <button aria-label="Close" onClick={() => open('')}>
            <LuX />
          </button>
        </div>
        {item ? (
          <Product o={item} preview={preview} />
        ) : panel === 'bag' ? (
          <Bag />
        ) : panel === 'review' ? (
          <Review />
        ) : panel === 'search' ? (
          <Search />
        ) : (
          <div className="menu">
            <Link href="/" onClick={() => open('')}>
              Home
            </Link>
            <Link href="/shop" onClick={() => open('')}>
              Shop all
            </Link>
            <Link href="/fitting-room" onClick={() => open('')}>
              Fitting Room
            </Link>
            <Nav />
            <Link href="/saved">Saved</Link>
            <Link href="/account">Account</Link>
          </div>
        )}
        <Notice />
      </div>
    </dialog>
  )
}
function Notice() {
  const { note } = useShop()
  return <div role="status">{note && <div className="toast">{note}</div>}</div>
}
export function Shop({
  offers,
  demo,
  offline,
  children,
  capsules = [],
}: {
  capsules?: Capsule[]
  offers: Offer[]
  demo: boolean
  offline: boolean
  children: ReactNode
}) {
  const store = useStore(offers, demo, capsules)
  const pathname = usePathname()
  const { lines, panel, open } = store
  return (
    <Store.Provider value={store}>
      <header>
        <button className="mobile" aria-label="Menu" onClick={() => open('menu')}>
          <LuMenu />
        </button>
        <Link href="/" className="wordmark">
          {brand === 'Arcetrix Fashion' ? (
            <>
              Arcetrix<span>FASHION</span>
            </>
          ) : (
            brand
          )}
        </Link>
        <nav>
          <Link href="/shop" aria-current={pathname === '/shop' ? 'page' : undefined}>
            Shop
          </Link>
          <Nav />
          <Link
            className="roomLink"
            href="/fitting-room"
            aria-current={pathname === '/fitting-room' ? 'page' : undefined}
          >
            Fitting Room
          </Link>
        </nav>
        <div className="tools">
          <button aria-label="Search" onClick={() => open('search')}>
            <LuSearch />
          </button>
          <Link className="desktop" aria-label="Account" href="/account">
            <LuUserRound />
          </Link>
          <Link aria-label="Saved" href="/saved">
            <LuHeart />
          </Link>
          <button className="bagIcon" aria-label="Shopping bag" onClick={() => open('bag')}>
            <LuShoppingBag />
            <b>{lines.reduce((n, l) => n + l.qty, 0)}</b>
          </button>
        </div>
      </header>
      <main>
        {offline && !['/payment/verify', '/track', '/account'].includes(pathname) ? (
          <section>
            <h1>Our boutiques are offline</h1>
            <p>Please try again shortly.</p>
            <button className="primary" onClick={() => location.reload()}>
              Retry
            </button>
          </section>
        ) : (
          children
        )}
      </main>
      <footer>
        <Link href="/">{brand}</Link>
        <Link href="/shop">Shop all</Link>
        <Link href="/fitting-room">Fitting Room</Link>
        <Link href="/track">Track order</Link>
        <Link href="/help">Delivery & returns</Link>
        <Link href="/boutiques">Boutiques</Link>
        <small>{demo ? 'Studio preview · Sample collection' : 'Nigeria · NGN'}</small>
      </footer>
      {panel ? <Drawer key={panel} /> : <Notice />}
    </Store.Provider>
  )
}
