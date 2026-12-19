import Link from 'next/link'
import { useState, useEffect, useRef } from 'react'
import { useShop } from './useShop'
import { money, keyOf, type Receipt, type Address } from '../lib/shop'
import { request, type Rate } from '../lib/request'
const labels = {
  firstName: 'First name',
  lastName: 'Last name',
  email: 'Email',
  phone: 'Phone',
  address: 'Street address',
  city: 'City / LGA',
  state: 'State',
  zipCode: 'Postcode',
}
const sample = {
  firstName: 'Ada',
  lastName: 'Example',
  email: 'ada@example.com',
  phone: '08000000000',
  address: '1 Sample Street',
  city: 'Garki',
  state: 'FCT - Abuja',
  zipCode: '900001',
}
export function Checkout({ verify = false }: { verify?: boolean }) {
  const { lines, find, demo, orders, loaded, update, open } = useShop()
  const [rate, setRate] = useState<Rate>()
  const [unpaid, restart] = useState(false)
  const [receipt, done] = useState<Receipt>()
  const [error, report] = useState('')
  const [busy, wait] = useState(false)
  const started = useRef(false)
  const [key, changeKey] = useState('')
  const [address, setAddress] = useState<Address>()
  const [remember, rememberAddress] = useState(false)
  useEffect(() => {
    if (!demo) {
      try {
        const saved = localStorage.getItem('af:delivery')
        if (saved) {
          setAddress(JSON.parse(saved))
          rememberAddress(true)
        }
      } catch {}
    }
  }, [demo])
  const groups = Array.from(new Set(lines.map((l) => find(l.offer)?.store)))
  const revision = JSON.stringify(lines)
  useEffect(() => {
    setRate(undefined)
    changeKey(crypto.randomUUID())
  }, [revision])
  function complete(order: Receipt, paid: typeof lines) {
    const remaining = lines
      .map((l) => ({ ...l, qty: l.qty - (paid.find((p) => keyOf(p) === keyOf(l))?.qty || 0) }))
      .filter((l) => l.qty > 0)
    update({ lines: remaining, orders: [order, ...orders.filter((o) => o.orderNumber !== order.orderNumber)] })
    done(order)
    sessionStorage.removeItem('fashion-payment')
  }
  async function confirm() {
    wait(true)
    report('')
    try {
      const pending = sessionStorage.getItem('fashion-payment')
      if (!pending) throw Error('No pending payment on this device. Check your orders before paying again.')
      const snapshot = JSON.parse(pending)
      const result = await request({ ...snapshot, action: 'verify' })
      if (result.retryCheckout) {
        sessionStorage.removeItem('fashion-payment')
        restart(true)
        return
      }
      if (result.order) complete(result.order, snapshot.lines)
    } catch (e) {
      report((e as Error).message)
    } finally {
      wait(false)
    }
  }
  useEffect(() => {
    if (verify && loaded && !started.current) {
      started.current = true
      void confirm()
    }
  }, [verify, loaded])
  async function submit(form: HTMLFormElement, decline = false) {
    wait(true)
    report('')
    try {
      const contact = Object.fromEntries(new FormData(form)) as Address
      if (!demo && !rate) {
        if (remember) localStorage.setItem('af:delivery', JSON.stringify(contact))
        else localStorage.removeItem('af:delivery')
      }
      const data = { lines, address: contact, key, action: rate ? 'pay' : 'quote', ...rate, decline }
      if (rate && !demo && sessionStorage.getItem('fashion-payment'))
        throw Error('A payment is pending. Verify it before starting another.')
      const result = await request(data)
      if (!rate) {
        setRate(result)
        setAddress(contact)
        return
      }
      if (result.order) complete(result.order, lines)
      else if (result.authorizationUrl) {
        sessionStorage.setItem(
          'fashion-payment',
          JSON.stringify({
            ...data,
            reference: result.reference,
            proof: result.proof,
            products: result.products,
          }),
        )
        location.assign(result.authorizationUrl)
      }
    } catch (e) {
      report((e as Error).message)
    } finally {
      wait(false)
    }
  }
  if (receipt)
    return (
      <section>
        <h1>{demo ? 'Preview complete' : 'Order received'}</h1>
        <p>
          {receipt.orderNumber} · {money(receipt.totalAmount)}
        </p>
        <p>{demo ? 'No payment or delivery was made.' : receipt.status}</p>
        <Link href="/account" className="under">
          View orders
        </Link>
      </section>
    )
  if (unpaid)
    return (
      <section>
        <h1>Payment link expired</h1>
        <p>Your bag is still here.</p>
        <Link className="primary" href="/checkout">
          Return to checkout
        </Link>
      </section>
    )
  if (verify)
    return (
      <section>
        <h1>Checking payment</h1>
        {error && (
          <>
            <p role="alert">{error}</p>
            <button className="primary" disabled={busy} onClick={confirm}>
              Retry verification
            </button>
            <Link href="/track">Track an order</Link>
          </>
        )}
      </section>
    )
  if (!loaded) return <section>Loading your bag…</section>
  if (!lines.length)
    return (
      <section>
        <h1>Your bag is empty</h1>
        <Link href="/shop">Browse pieces</Link>
      </section>
    )
  return (
    <section>
      <h1>Checkout</h1>
      {demo && (
        <p className="preview">Studio preview · Sample address and simulated payment. No real orders.</p>
      )}
      <div className="checkout">
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault()
            void submit(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter?.id === 'decline')
          }}
        >
          <h3>Delivery details</h3>
          {!demo && (
            <label>
              <input
                type="checkbox"
                checked={remember}
                disabled={!!rate}
                onChange={(e) => rememberAddress(e.target.checked)}
              />
              Save on this device
            </label>
          )}
          {Object.entries(labels).map(([id, label]) => (
            <label key={id + String(!!address)}>
              {label}
              <input
                required
                name={id}
                type={id === 'email' ? 'email' : id === 'phone' ? 'tel' : 'text'}
                maxLength={id.includes('Name') ? 50 : 150}
                readOnly={!!rate || busy}
                defaultValue={(address || (demo ? sample : undefined))?.[id as keyof Address]}
              />
            </label>
          ))}
          {rate && (
            <button
              type="button"
              onClick={() => {
                setRate(undefined)
                changeKey(crypto.randomUUID())
                report('')
              }}
            >
              Edit details
            </button>
          )}
          {error && (
            <p role="alert">
              {error} {!demo && <Link href="/payment/verify">Check pending payment</Link>}
            </p>
          )}
          <button className="primary" disabled={busy}>
            {busy
              ? 'Please wait…'
              : rate
                ? (demo ? 'Simulate payment ' : 'Pay with Korapay ') + money(rate.total)
                : 'Review delivery'}
          </button>
          {demo && rate && (
            <button id="decline" disabled={busy}>
              Test a declined payment
            </button>
          )}
        </form>
        <div>
          <div className="heading">
            <h3>Your order</h3>
            <button className="under" onClick={() => open('bag')}>
              Edit bag
            </button>
          </div>
          {groups.map((g) => {
            const group = lines.filter((l) => find(l.offer)?.store === g)
            return (
              <div key={g || 'missing'}>
                <h4>{find(group[0].offer)?.boutique || 'Unavailable'}</h4>
                {group.map((l) => {
                  const o = find(l.offer),
                    v = o?.variants.find((v) => v.id === l.variant)
                  return (
                    <div className="line" key={keyOf(l)}>
                      <img src={v?.image || o?.images[0]} alt="" />
                      <span>
                        {o?.name} × {l.qty}
                        <br />
                        <small>
                          {v?.size} · {v?.colour}
                        </small>
                      </span>
                      {money(l.price * l.qty)}
                    </div>
                  )
                })}
                {rate && (
                  <p>
                    Estimated delivery · {rate.deliveryDaysMin}–{rate.deliveryDaysMax} days
                    {demo ? ' · ₦2,500' : ''}
                  </p>
                )}
              </div>
            )
          })}
          <p>Subtotal · {money(lines.reduce((n, l) => n + l.price * l.qty, 0))}</p>
          {rate && (
            <>
              <p>Delivery · {money(rate.fee)}</p>
              <h3>Total · {money(rate.total)}</h3>
            </>
          )}
        </div>
      </div>
    </section>
  )
}
