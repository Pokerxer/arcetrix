'use client'
import Link from 'next/link'
import { useState, useEffect } from 'react'
import { Order } from './Orders'
import { Home } from './Home'
import { Studio } from './Studio'
import { Catalogue } from './ShopPage'
import { Grid, Boutiques } from './Catalogue'
import { Bag } from './Bag'
import { Product } from './Purchase'
import { Checkout } from './Checkout'
import { request } from '../lib/request'
import { useShop } from './useShop'
import { lookUrl, type Receipt } from '../lib/shop'
function Account({ tracking }: { tracking: boolean }) {
  const { demo, orders } = useShop()
  const [remote, set] = useState<Receipt[]>()
  const [error, report] = useState('')
  const [result, show] = useState<Receipt>()
  const history = () =>
    request({ action: 'history' })
      .then((r) => set(r.orders))
      .catch(() => set(undefined))
  useEffect(() => {
    if (!demo && !tracking) void history()
  }, [tracking, demo])
  return (
    <section className="account">
      <h1>{tracking ? 'Track order' : 'Your account'}</h1>
      {tracking ? (
        <form
          className="form"
          onSubmit={async (e) => {
            e.preventDefault()
            const fields = Object.fromEntries(new FormData(e.currentTarget))
            show(undefined)
            report('')
            try {
              const order = demo
                ? orders.find((o) => o.orderNumber === fields.orderReference)
                : (await request({ action: 'track', ...fields })).order
              if (!order) throw Error('No matching order.')
              show(order)
            } catch (e) {
              report((e as Error).message)
            }
          }}
        >
          <input name="orderReference" required placeholder="Order number" />
          {!demo && <input name="contact" required placeholder="Checkout email or phone" />}
          <button className="primary">Track order</button>
        </form>
      ) : (
        <>
          {demo ? (
            <p>Preview orders and saved pieces are stored on this device.</p>
          ) : remote ? (
            <button
              onClick={async () => {
                await request({ action: 'logout' })
                set(undefined)
              }}
            >
              Sign out
            </button>
          ) : (
            <form
              className="form"
              onSubmit={async (e) => {
                e.preventDefault()
                report('')
                try {
                  await request({ action: 'login', ...Object.fromEntries(new FormData(e.currentTarget)) })
                  await history()
                } catch (e) {
                  report((e as Error).message)
                }
              }}
            >
              <input type="email" name="email" autoComplete="email" required placeholder="Email" />
              <input
                name="password"
                required
                type="password"
                autoComplete="current-password"
                placeholder="Password"
              />
              <button className="primary">Sign in</button>
            </form>
          )}
          <p>
            <Link className="under" href="/saved">
              Saved looks
            </Link>{' '}
            ·{' '}
            <Link className="under" href="/track">
              Track order
            </Link>
          </p>
          {!demo && (
            <button
              className="under"
              onClick={() => {
                localStorage.removeItem('af:delivery')
                report('Saved delivery details cleared.')
              }}
            >
              Clear saved address
            </button>
          )}
          <h2>Orders</h2>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {(tracking ? (result ? [result] : []) : remote || orders).map((o) => (
        <Order key={o.orderNumber} order={o} />
      ))}
    </section>
  )
}
export function Route({ path, query }: { path: string[]; query: Record<string, string> }) {
  const { find, saved, looks, update, demo, replaceLook } = useShop()
  const [p, id] = path
  if (!p) return <Home />
  if (p === 'fitting-room') return <Studio />
  if (p === 'boutiques' && !id) return <Boutiques />
  if (p === 'shop' || p === 'boutiques')
    return <Catalogue group={p === 'shop' ? id : ''} store={p === 'boutiques' ? id : undefined} q={query} />
  if (p === 'product') {
    const o = find(id)
    return o ? (
      <Product key={id} o={o} full preview={query.variant} />
    ) : (
      <section>
        Piece unavailable. <Link href="/shop">Shop all</Link>
      </section>
    )
  }
  if (p === 'bag')
    return (
      <section className="account">
        <Bag />
      </section>
    )
  if (p === 'checkout' || p === 'payment') return <Checkout verify={p === 'payment'} />
  if (p === 'saved')
    return (
      <>
        <section>
          <h1>Saved looks</h1>
          {!looks.length && (
            <Link className="under" href="/fitting-room">
              Create a look
            </Link>
          )}
          {looks.map((look, i) => (
            <div className="line" key={i}>
              <Link href={lookUrl(look)} onClick={() => replaceLook(look)}>
                {Object.values(look).map((id) => (
                  <img key={id} src={find(id)?.images[0]} alt={find(id)?.name} />
                ))}
              </Link>
              <Link href={lookUrl(look)} onClick={() => replaceLook(look)}>
                Wear look
              </Link>
              <button onClick={() => update({ looks: looks.filter((l) => l !== look) })}>Remove</button>
            </div>
          ))}
        </section>
        <Grid title="Saved pieces" list={saved.flatMap((id) => find(id) || [])} />
      </>
    )
  if (p === 'help')
    return (
      <section className="account">
        <h1>Delivery & returns</h1>
        <p>
          Pieces from different boutiques may arrive separately. Review your delivery quote and estimated dates
          before payment.
        </p>
        <h3>Returns and exchanges</h3>
        <p>
          Include the order number, boutique, item, size and reason when requesting a return or exchange.
          Eligibility depends on the boutique’s policy.
        </p>
        {demo ? (
          <p>Sample orders do not ship.</p>
        ) : process.env.NEXT_PUBLIC_FASHION_SUPPORT ? (
          <a
            className="under"
            href={
              'mailto:' + (process.env.NEXT_PUBLIC_FASHION_SUPPORT || '') + '?subject=Fashion%20order%20support'
            }
          >
            Email support
          </a>
        ) : (
          <Link className="under" href="/track">
            Find my order
          </Link>
        )}
      </section>
    )
  return <Account key={p} tracking={p === 'track'} />
}
