import Link from 'next/link'
import { useState } from 'react'
import { LuBookmark, LuRotateCcw, LuShare2, LuChevronLeft, LuChevronRight, LuX } from 'react-icons/lu'
import { ModelPicker } from './ModelPicker'
import { fits, demoLooks, scaleFor } from '../lib/models'
import { photo } from '../lib/studio'
import { useShop } from './useShop'
import { type Offer, money, available, lookUrl } from '../lib/shop'
export function Studio() {
  const {
    offers,
    model,
    fit,
    choose: putOn,
    capsules,
    look,
    replaceLook,
    undoLook,
    find,
    inspect,
    demo,
    open,
    update,
    looks,
    say,
    choices,
  } = useShop()
  const [drag, setDrag] = useState('')
  const [tab, select] = useState('Tops')

  const [failed, fail] = useState('')
  const selected = Object.values(look).flatMap((id) => find(id) || [])
  const main = selected.filter((o) => ['top', 'bottom', 'dress'].includes(o.slot))
  const src = photo(look, offers, choices, capsules, demo, model, fit.size)
  const wardrobe = offers.filter((o) => fits(o, model))
  const rack = wardrobe.filter((o) => look[o.slot] !== o.id)
  const upper = rack.filter((o) => o.slot === 'top' || o.slot === 'dress')
  const lower = rack.filter((o) => o.slot === 'bottom')
  const extras = (o: Offer) => ['bag', 'jewellery', 'shoes'].includes(o.slot)
  const accessories =
    demo && model === 'Female' ? ['gold', 'mini', 'pumps', 'sandal'].map(find) : rack.filter(extras)
  const sparse = demo && model !== 'Female'
  const tabs = [
    { name: 'Tops', items: wardrobe.filter((o) => o.slot === 'top') },
    { name: 'Bottoms', items: wardrobe.filter((o) => o.slot === 'bottom') },
    { name: 'Dresses', items: wardrobe.filter((o) => o.slot === 'dress') },
    { name: 'Accessories', items: wardrobe.filter(extras) },
  ].filter((t) => t.items.length)
  const activeTab = tabs.find((t) => t.name === tab) || tabs[0]
  const total = selected.reduce(
    (sum, o) => sum + (o.variants.find((v) => v.id === choices[o.id]) || available(o)).price,
    0,
  )
  const active = looks.some((l) => JSON.stringify(l) === JSON.stringify(look))

  function choose(o: Offer) {
    putOn(o)
    say(o.name + ' selected')
  }
  function change(step: number) {
    const combos = demoLooks(model)
    const index = combos.findIndex(
      (l) => l.top === look.top && l.bottom === look.bottom && l.dress === look.dress,
    )
    const next = combos[(index + step + combos.length) % combos.length]
    const retained = Object.fromEntries(selected.filter(extras).map((o) => [o.slot, o.id]))
    replaceLook({ ...next, ...retained })
  }
  function cutout(o: Offer | undefined, position: string, quick = false) {
    if (!o) return null
    return (
      <button
        key={o.id}
        aria-label={(quick ? 'Wear ' : 'View ') + o.name}
        title={o.name}
        className={'cut ' + position}
        draggable
        onDragStart={(e) => {
          setDrag(o.id)
          e.dataTransfer.setData('text/plain', o.id)
          e.dataTransfer.effectAllowed = 'copy'
        }}
        onDragEnd={() => setDrag('')}
        onClick={() => (quick ? choose(o) : inspect(o.id))}
      >
        <img
          src={o.variants.find((v) => v.id === choices[o.id])?.image || o.images[0] || available(o).image}
          draggable={false}
          alt={o.name}
        />
        <span>{o.name}</span>
      </button>
    )
  }
  const studio = Boolean(src && failed !== src)
  const board = selected
  if (!offers.length)
    return (
      <section>
        <h1>New collections coming soon</h1>
        <p>There are no published pieces to shop yet.</p>
      </section>
    )
  return (
    <div className="studio">
      <ModelPicker hasPhoto={studio} />
      <div className={'stage ' + (drag ? 'drag' : '')}>
        {studio && (
          <div className="rails">
            {sparse ? (
              <>
                {cutout(upper[0], 'near left single')}
                {cutout(accessories[0], 'near right single')}
              </>
            ) : (
              <>
                {cutout(upper[0], 'near left')}
                {cutout(upper[1], 'near right')}
                {cutout(lower[0], 'near left low')}
                {cutout(lower[1], 'near right low')}
                {cutout(accessories[0], 'far left')}
                {cutout(accessories[1], 'far right')}
                {cutout(accessories[2], 'far left low')}
                {cutout(accessories[3], 'far right low')}
              </>
            )}
          </div>
        )}
        <div
          className="model"
          onDragOver={(e) => {
            if (drag) e.preventDefault()
          }}
          onDrop={(e) => {
            e.preventDefault()
            const o = find(drag)
            setDrag('')
            if (o) choose(o)
          }}
        >
          {studio ? (
            <>
              <div className="scaledFigure" style={{ transform: 'scale(' + scaleFor(fit.height) + ')' }}>
                <img
                  className="person"
                  fetchPriority="high"
                  key={src}
                  src={src}
                  onError={() => fail(src!)}
                  alt={
                    model +
                    ' model, size ' +
                    fit.size +
                    ', ' +
                    fit.height +
                    ' cm, wearing ' +
                    main.map((o) => o.name).join(' and ')
                  }
                />
                {main.map((o) => (
                  <button
                    key={o.id}
                    className={'zone ' + o.slot}
                    aria-label={'Details for ' + o.name}
                    onClick={() => inspect(o.id)}
                  />
                ))}
              </div>
              <div className="extras">
                {selected.filter((o) => !main.includes(o)).map((o) => cutout(o, 'extra'))}
              </div>
            </>
          ) : (
            <div className="board">
              {board.map((o) => cutout(o, 'flat'))}
              {!board.length && <Link href="/shop">Browse the collection</Link>}
            </div>
          )}
          {drag && (
            <span className="drop">
              {['bag', 'shoes', 'jewellery'].includes(find(drag)?.slot || '') ? 'Add to look' : 'Drop to wear'}
            </span>
          )}
        </div>
        {demo && (
          <div className="cycle">
            <button aria-label="Previous look" onClick={() => change(-1)}>
              <LuChevronLeft />
            </button>
            <button aria-label="Next look" onClick={() => change(1)}>
              <LuChevronRight />
            </button>
          </div>
        )}
      </div>
      {!demo && <div className="liveTray">{rack.slice(0, 12).map((o) => cutout(o, '', true))}</div>}
      {demo && (
        <div className="mobile tray">
          <div>
            {tabs.map((t) => (
              <button key={t.name} aria-pressed={t === activeTab} onClick={() => select(t.name)}>
                {t.name}
              </button>
            ))}
          </div>
          <div>{activeTab?.items.map((o) => cutout(o, look[o.slot] === o.id ? 'picked' : '', true))}</div>
        </div>
      )}
      <div className="lookInfo">
        <div className="worn">
          {selected.map((o) => (
            <span key={o.id}>
              <button onClick={() => inspect(o.id)}>
                {o.name}{' '}
                <small>{money((o.variants.find((v) => v.id === choices[o.id]) || available(o)).price)}</small>
              </button>
              {!main.includes(o) && (
                <button
                  aria-label={'Remove ' + o.name}
                  onClick={() => {
                    const next = { ...look }
                    delete next[o.slot]
                    replaceLook(next)
                  }}
                >
                  <LuX />
                </button>
              )}
            </span>
          ))}
        </div>
        <div className="actions">
          <button aria-label="Undo or reset look" title="Undo or reset" onClick={undoLook}>
            <LuRotateCcw />
          </button>
          <button className="primary" disabled={!selected.length} onClick={() => open('review')}>
            Shop the look <span>·</span> {money(total)}
          </button>
          <button
            aria-label="Save look"
            title="Save look"
            disabled={!selected.length}
            onClick={() => {
              update({
                looks: active
                  ? looks.filter((l) => JSON.stringify(l) !== JSON.stringify(look))
                  : [look, ...looks],
              })
              say(active ? 'Look removed' : 'Look saved')
            }}
          >
            <LuBookmark fill={active ? 'currentColor' : 'none'} />
          </button>
          <button
            aria-label="Share look"
            title="Share look"
            onClick={async () => {
              const url = location.origin + lookUrl(look)
              try {
                await navigator.clipboard.writeText(url)
                say('Look link copied')
              } catch {
                prompt('Copy this link', url)
              }
            }}
          >
            <LuShare2 />
          </button>
        </div>
      </div>
    </div>
  )
}
