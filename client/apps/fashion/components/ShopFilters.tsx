import { useEffect, useRef, useState } from 'react'
import { LuX } from 'react-icons/lu'
import type { Offer } from '../lib/shop'
import { filterOptions, labels, shopResults, type Query } from '../lib/shopResults'

export function ShopFilters({
  base,
  query,
  store,
  apply,
  close,
}: {
  base: Offer[]
  query: Query
  store?: string
  apply: (q: Query) => void
  close: () => void
}) {
  const [draft, set] = useState(query)
  const dialog = useRef<HTMLDialogElement>(null)
  const options = filterOptions(base, draft)
  const count = shopResults(base, draft).length
  const invalid = !!draft.min && !!draft.max && Number(draft.min) > Number(draft.max)
  function change(field: string, value: string) {
    set((prev) => ({ ...prev, [field]: value }))
  }
  useEffect(() => {
    const el = dialog.current!
    const overflow = document.body.style.overflow
    const trigger = document.activeElement
    document.body.style.overflow = 'hidden'
    el.showModal()
    return () => {
      el.close()
      document.body.style.overflow = overflow
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true })
    }
  }, [])
  return (
    <dialog
      className="shopFilters"
      ref={dialog}
      aria-labelledby="shopFilterTitle"
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!invalid && count) apply(draft)
        }}
      >
        <div className="shopFilterTop">
          <h2 id="shopFilterTitle">Filters</h2>
          <button type="button" aria-label="Close filters" onClick={close}>
            <LuX />
          </button>
        </div>
        <div className="shopFilterBody">
          {draft.q && (
            <button className="shopTag" type="button" onClick={() => change('q', '')}>
              Search “{draft.q}” <LuX />
            </button>
          )}
          {(['category', 'size', 'colour'] as const).map(
            (field) =>
              options[field].length > 0 && (
                <fieldset key={field}>
                  <legend>{labels[field]}</legend>
                  <div className="shopPicks">
                    {options[field].map((value) => (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={draft[field] === value}
                        onClick={() => change(field, draft[field] === value ? '' : value)}
                      >
                        {value}
                      </button>
                    ))}
                  </div>
                </fieldset>
              ),
          )}
          <fieldset>
            <legend>Price (₦)</legend>
            <div className="shopPrices">
              {['min', 'max'].map((field) => (
                <label key={field}>
                  {field === 'min' ? 'Minimum' : 'Maximum'}
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="any"
                    value={draft[field] || ''}
                    placeholder={field === 'min' ? '0' : 'No limit'}
                    onChange={(e) => change(field, e.target.value)}
                  />
                </label>
              ))}
            </div>
            {invalid && <p role="alert">Maximum price must be at least the minimum.</p>}
          </fieldset>
          {(['boutique', 'brand', 'occasion', 'location'] as const).map(
            (field) =>
              !(store && field === 'boutique') &&
              options[field].length > 0 && (
                <label className="shopSelect" key={field}>
                  {labels[field]}
                  <select
                    name={field}
                    value={draft[field] || ''}
                    onChange={(e) => change(field, e.target.value)}
                  >
                    <option value="">All</option>
                    {options[field].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
              ),
          )}
        </div>
        <div className="shopFilterFoot">
          <button
            type="button"
            className="under"
            onClick={() => set({ sort: query.sort || '', view: query.view || '' })}
          >
            Reset all
          </button>
          <button className="primary" disabled={!count || invalid} aria-live="polite">
            {count ? 'Show ' + count + (count === 1 ? ' piece' : ' pieces') : 'No matches'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
