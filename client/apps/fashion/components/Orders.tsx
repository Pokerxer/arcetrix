import { useState } from 'react'
import { request } from '../lib/request'
import { type Receipt, money } from '../lib/shop'
import { useShop } from './useShop'

export type ShipmentGroup = {
  merchantName: string
  status: string
  items: { name: string; quantity: number; delivered: number }[]
  shipments: { method: string; status: string }[]
  refunds: { amountMinor: number; status: string }[]
}

export function Order({ order: o }: { order: Receipt }) {
  const { demo } = useShop()
  const [groups, set] = useState<ShipmentGroup[]>()
  const [error, report] = useState('')
  const [draft, prepare] = useState('')
  const support = process.env.NEXT_PUBLIC_FASHION_SUPPORT
  async function track() {
    try {
      const r = await request({ action: 'shipments', orderId: o._id })
      set(r.groups)
      report('')
    } catch (e) {
      report((e as Error).message)
    }
  }
  return (
    <div className="order">
      <strong>{o.orderNumber}</strong> · {o.status.replaceAll('_', ' ')}{' '}
      {o.totalAmount != null && money(o.totalAmount)}
      {o.note && <p>{o.note}</p>}
      {o.items?.map((item, i) => (
        <p key={i}>
          {item.name} {item.size} × {item.quantity}
        </p>
      ))}
      {o._id && !demo && (
        <button className="under" onClick={track}>
          Track shipments
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      {groups?.length === 0 && <p>Individual shipment updates are not available yet.</p>}
      {groups?.map((g, i) => (
        <div key={i}>
          <h4>
            {g.merchantName} · {g.status}
          </h4>
          {g.items.map((item, j) => (
            <p key={j}>
              {item.name} · {item.delivered} of {item.quantity} delivered
            </p>
          ))}
          {g.shipments.map((s, j) => (
            <p key={j}>
              {s.method.replaceAll('_', ' ')} · {s.status}
            </p>
          ))}
          {g.refunds.map((s, j) => (
            <p key={j}>
              Refund · {money(s.amountMinor / 100)} · {s.status}
            </p>
          ))}
        </div>
      ))}
      <details>
        <summary>Request a return or exchange</summary>
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault()
            const data = new FormData(e.currentTarget)
            prepare(
              [
                data.get('kind') + ' request for ' + o.orderNumber,
                'Item: ' + data.get('item'),
                'Reason: ' + data.get('reason'),
              ].join('\n'),
            )
          }}
        >
          <select name="kind" aria-label="Request type">
            <option>Return</option>
            <option>Exchange</option>
          </select>
          {o.items?.length ? (
            <select aria-label="Select item" name="item">
              {o.items.map((item, i) => (
                <option key={i}>
                  {item.name} {item.size}
                </option>
              ))}
            </select>
          ) : (
            <input required name="item" placeholder="Item and size" />
          )}
          <input name="reason" required placeholder="Reason for request" />
          <button className="outline">Prepare request</button>
        </form>
        {draft && (
          <>
            <p style={{ whiteSpace: 'pre-line' }}>{draft}</p>
            {!demo && support ? (
              <a
                className="under"
                href={
                  'mailto:' +
                  support +
                  '?subject=' +
                  encodeURIComponent('Order ' + o.orderNumber) +
                  '&body=' +
                  encodeURIComponent(draft)
                }
              >
                Open email draft
              </a>
            ) : (
              <small>Draft only · No request sent</small>
            )}
          </>
        )}
      </details>
    </div>
  )
}
