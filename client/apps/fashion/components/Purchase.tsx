import { productPhotos } from '../lib/cardPhotos'
import { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { LuHeart, LuZoomIn, LuZoomOut } from 'react-icons/lu'
import { useShop } from './useShop'
import { type Offer, type Line, type Variant, money, available } from '../lib/shop'
import { Grid } from './Catalogue'
function line(o: Offer, v: Variant): Line {
  return { offer: o.id, variant: v.id, price: v.price, qty: 1 }
}
function useSelection(o: Offer, preview?: string) {
  const { choices, update } = useShop()
  const [changed, markChanged] = useState(false)
  const initial = !changed && o.variants.find((v) => v.id === preview && v.stock > 0)
  const chosen = o.variants.find(
    (v) => v.id === choices[o.id] && v.stock > 0 && (!initial || initial.id === v.id),
  )
  const [preference, set] = useState((chosen || initial || available(o)).colour)
  const colour =
    chosen?.colour || (o.variants.some((v) => v.colour === preference) ? preference : available(o).colour)
  const options = o.variants.filter((v) => v.colour === colour)
  const selected =
    chosen?.colour === colour ? chosen : o.variants.length === 1 && options[0].stock ? options[0] : undefined
  const ready = options.filter((v) => v.stock > 0)
  const v =
    selected ||
    (initial && initial.colour === colour && initial) ||
    ready.reduce((best, next) => (next.price < best.price ? next : best), ready[0] || options[0])
  const price =
    (!selected &&
    ready.some((variant) => variant.price > v.price) &&
    !ready.some((variant) => variant.price < v.price)
      ? 'From '
      : '') + money(v.price)
  const status = !ready.length ? 'Sold out' : selected ? 'In stock · ' + selected.size : 'Select a size'
  function pick(id: string) {
    markChanged(true)
    update({ choices: { ...choices, [o.id]: id } })
  }
  return {
    selected,
    v,
    price,
    status,
    picker: (
      <div className="variantPicker">
        <div className="colours" role="group" aria-label="Colour">
          <small>Colour</small>
          {Array.from(new Set(o.variants.map((v) => v.colour))).map((c) => (
            <button
              key={c}
              aria-pressed={colour === c}
              onClick={() => {
                if (c !== colour) {
                  set(c)
                  const eligible = o.variants.filter((v) => v.colour === c)
                  pick(eligible.length === 1 && eligible[0].stock ? eligible[0].id : '')
                }
              }}
            >
              {c}
            </button>
          ))}
        </div>
        <div className="sizeHeading">
          <span>Size</span>
          <span role="status">{status}</span>
        </div>
        <div className="sizes" role="group" aria-label="Size">
          {options.map((v) => (
            <button
              key={v.id}
              disabled={v.stock <= 0}
              aria-label={v.stock > 0 ? v.size : v.size + ' sold out'}
              aria-pressed={v.id === selected?.id}
              onClick={() => pick(v.id)}
            >
              {v.size}
            </button>
          ))}
        </div>
      </div>
    ),
  }
}
function Gallery({ o, v }: { o: Offer; v: Variant }) {
  const [photo, pick] = useState(0)
  const [zoom, toggle] = useState(false)
  const images = productPhotos(o, v)
  return (
    <div className="imagePicker">
      <button
        aria-label={zoom ? 'Reset zoom' : 'Zoom product'}
        aria-pressed={zoom}
        className={'gallery ' + (zoom ? 'zoom' : '')}
        onClick={() => toggle(!zoom)}
      >
        <img src={images[photo] || images[0]} alt={o.name + ' in ' + v.colour} />
        <span className="zoomHint" aria-hidden="true">
          {zoom ? <LuZoomOut /> : <LuZoomIn />}
        </span>
      </button>
      {images.length > 1 && (
        <div className="thumbs">
          {images.map((url, i) => (
            <button
              key={url}
              onClick={() => {
                pick(i)
                toggle(false)
              }}
              aria-label={'View ' + o.name + ', image ' + (i + 1) + ' of ' + images.length}
              aria-pressed={photo === i}
            >
              <img src={url} alt="" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
export function Product({ o, full = false, preview }: { o: Offer; full?: boolean; preview?: string }) {
  const { offers, inspect, add, tryItem, open, look, saved, save, demo } = useShop()
  const { v, selected, picker, price, status } = useSelection(o, preview)
  const [features, tab] = useState(false)
  const worn = look[o.slot] === o.id
  const inRoom = usePathname() === '/fitting-room'
  const sellers = offers.filter(
    (p) =>
      p.id !== o.id &&
      p.product === o.product &&
      p.variants.some((s) => s.colour === v.colour && s.size === v.size && s.stock),
  )
  return (
    <>
      <div className={full ? 'product full' : 'product'}>
        <Gallery o={o} v={v} key={v.colour + ':' + (v.image || '')} />
        <div className="details">
          <div className="heading">
            <Link className="eyebrow" onClick={() => open('')} href={'/boutiques/' + o.store}>
              {o.boutique} · {o.location}
            </Link>
            <button aria-label="Save piece" aria-pressed={saved.includes(o.id)} onClick={() => save(o.id)}>
              <LuHeart fill={saved.includes(o.id) ? 'currentColor' : 'none'} />
            </button>
          </div>
          <h2>{o.name}</h2>
          <strong aria-live="polite">{price}</strong>
          {picker}
          <details>
            <summary>Size guide</summary>
            <p>
              {o.slot === 'shoes'
                ? 'EU indicates European shoe sizing.'
                : o.slot === 'bottom'
                  ? 'W indicates waist measurement in inches. Measure around your natural waist.'
                  : 'Compare the label with a similar piece you own. Sizing can vary by boutique.'}{' '}
              Available labels are shown as listed by {o.boutique}.
            </p>
          </details>
          <div className="tabs">
            <button aria-pressed={!features} onClick={() => tab(false)}>
              Details
            </button>
            <button aria-pressed={features} onClick={() => tab(true)}>
              Features
            </button>
          </div>
          {features ? (
            <p>{[o.fabric, o.care, o.occasion, o.category].filter(Boolean).join(' · ')}</p>
          ) : (
            <p>
              {o.description || o.brand}
              <br />
              Delivery calculated at checkout.{' '}
              <Link href="/help" className="under">
                Returns
              </Link>
            </p>
          )}
          {sellers.map((p) => (
            <button key={p.id} onClick={() => inspect(p.id)}>
              Also at {p.boutique} ·{' '}
              {money(p.variants.find((s) => s.colour === v.colour && s.size === v.size && s.stock)!.price)}
            </button>
          ))}
          {!full && (
            <Link
              className="under"
              onClick={() => open('')}
              href={'/product/' + o.id + (preview ? '?variant=' + encodeURIComponent(v.id) : '')}
            >
              View full product
            </Link>
          )}
          <div className="purchase productActions">
            <div className="selectionRecap">
              <span>
                {v.colour} · {selected ? selected.size : status}
              </span>
              <b>{price}</b>
            </div>
            <button className="outline" disabled={worn && inRoom} onClick={() => tryItem(o)}>
              {worn && inRoom
                ? 'In look'
                : demo && ['top', 'bottom', 'dress'].includes(o.slot)
                  ? 'Try on'
                  : 'Style it'}
            </button>
            <button
              className="primary"
              disabled={!selected}
              onClick={() => selected && add([line(o, selected)])}
            >
              Add to bag
            </button>
          </div>
        </div>
      </div>
      {full && (
        <Grid
          title="Complete the look"
          list={offers.filter((p) => p.slot !== o.slot && p.department === o.department).slice(0, 4)}
        />
      )}
    </>
  )
}
function ReviewRow({ o, included, toggle }: { o: Offer; included: boolean; toggle: () => void }) {
  const { v, picker, price } = useSelection(o)
  return (
    <div className="line">
      <input type="checkbox" checked={included} onChange={toggle} aria-label={'Include ' + o.name} />
      <img src={v.image || o.images[0]} alt="" />
      <div>
        <small>{o.boutique}</small>
        <h4>{o.name}</h4>
        {price}
        {included && picker}
      </div>
    </div>
  )
}
export function Review() {
  const { look, find, choices, add } = useShop()
  const [skip, set] = useState<string[]>([])
  const pieces = Object.values(look).flatMap((id) => find(id) || [])
  const lines = pieces
    .filter((o) => !skip.includes(o.id))
    .map((o) => {
      const v = o.variants.find((v) => v.id === choices[o.id] && v.stock)
      return { o, v: v || (o.variants.length === 1 && available(o).stock > 0 ? available(o) : undefined) }
    })
  const missing = lines.find((l) => !l.v)
  return (
    <>
      <h2>Your look</h2>
      {pieces.map((o) => (
        <ReviewRow
          key={o.id}
          o={o}
          included={!skip.includes(o.id)}
          toggle={() => set(skip.includes(o.id) ? skip.filter((x) => x !== o.id) : [...skip, o.id])}
        />
      ))}
      {missing && <p role="status">Select a size for {missing.o.name}.</p>}
      <div className="purchase">
        <button
          disabled={!!missing || !lines.length}
          className="primary"
          onClick={() => add(lines.map((l) => line(l.o, l.v!)))}
        >
          Add to bag{!missing && lines.length > 0 && ' · ' + money(lines.reduce((n, l) => n + l.v!.price, 0))}
        </button>
      </div>
    </>
  )
}
