import Link from 'next/link'
import { LuMinus, LuPlus, LuTrash2 } from 'react-icons/lu'
import { useShop } from './useShop'
import { money, keyOf, type Line } from '../lib/shop'
export function Bag() {
  const { lines, find, update, open, save, saved } = useShop()
  const stores = Array.from(new Set(lines.map((l) => find(l.offer)?.store)))
  const change = (l: Line, qty: number) =>
    update({ lines: lines.map((x) => (x === l ? { ...x, qty } : x)).filter((x) => x.qty > 0) })
  return (
    <>
      <h2>{lines.length ? 'Your bag' : 'Your bag is empty'}</h2>
      {stores.map((store) => (
        <div key={store || 'missing'}>
          <h4>{find(lines.find((l) => find(l.offer)?.store === store)?.offer)?.boutique || 'Unavailable'}</h4>
          {lines
            .filter((l) => find(l.offer)?.store === store)
            .map((l) => {
              const o = find(l.offer),
                v = o?.variants.find((v) => v.id === l.variant)
              return (
                <div className="line" key={keyOf(l)}>
                  <img src={v?.image || o?.images[0]} alt="" />
                  <div>
                    <h4>{o?.name ?? 'Removed listing'}</h4>
                    <small>
                      {v?.colour} · {v?.size}
                    </small>
                    <p>{money(l.price * l.qty)}</p>
                    {(!v || v.stock < l.qty || v.price !== l.price) && (
                      <p role="alert">Availability or price changed. Reselect this piece.</p>
                    )}
                    <div className="quantity">
                      <button aria-label="Decrease" disabled={l.qty === 1} onClick={() => change(l, l.qty - 1)}>
                        <LuMinus />
                      </button>
                      {l.qty}
                      <button
                        aria-label="Increase"
                        disabled={!v || l.qty >= v.stock}
                        onClick={() => change(l, l.qty + 1)}
                      >
                        <LuPlus />
                      </button>
                      <button aria-label="Remove" onClick={() => change(l, 0)}>
                        <LuTrash2 />
                      </button>
                      {o && (
                        <button
                          onClick={() => {
                            if (!saved.includes(o.id)) save(o.id)
                            change(l, 0)
                          }}
                        >
                          Save for later
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
        </div>
      ))}
      {lines.length > 0 && (
        <>
          <p>Subtotal · {money(lines.reduce((n, l) => n + l.price * l.qty, 0))}</p>
          <Link className="primary" href="/checkout" onClick={() => open('')}>
            Checkout
          </Link>
        </>
      )}
      <Link className="outline" href="/shop" onClick={() => open('')}>
        Continue shopping
      </Link>
    </>
  )
}
