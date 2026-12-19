import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useMemo, useState } from 'react'
import { LuSlidersHorizontal, LuSearch, LuX, LuChevronDown, LuLayoutGrid, LuGrid3X3 } from 'react-icons/lu'
import { ShopIntro } from './ShopIntro'
import { ShopFilters } from './ShopFilters'
import { Grid } from './Catalogue'
import { useShop } from './useShop'
import { matches } from './Navigation'
import { labels, shopResults, shopUrl, type Query } from '../lib/shopResults'
import { money } from '../lib/shop'

export function Catalogue({ group = '', store, q }: { group?: string; store?: string; q: Query }) {
  const { offers } = useShop()
  const router = useRouter()
  const categoryBar = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const bar = categoryBar.current
    const active = bar?.querySelector<HTMLElement>('[aria-current]')
    if (bar && active)
      bar.scrollLeft = Math.max(0, active.offsetLeft - (bar.clientWidth - active.offsetWidth) / 2)
  }, [q.category, group, store])
  const [filtering, toggle] = useState(false)
  const path = store ? '/boutiques/' + encodeURIComponent(store) : group ? '/shop/' + group : '/shop'
  const base = useMemo(
    () =>
      offers.filter(
        (o) => (store ? o.store === store : matches(o, group)) && o.variants.some((v) => v.stock > 0),
      ),
    [offers, group, store],
  )
  const results = useMemo(() => shopResults(base, q), [base, q])
  const categories = Array.from(new Set(base.map((o) => o.category).filter(Boolean)))
  const active = Object.keys(labels).filter((key) => q[key]) as (keyof typeof labels)[]
  const url = (patch: Query) => shopUrl(path, { ...q, ...patch })
  const apply = (draft: Query) => {
    toggle(false)
    router.push(shopUrl(path, draft), { scroll: false })
  }
  const reset = shopUrl(path, { sort: q.sort || '', view: q.view || '' })
  const roomy = q.view === 'large'
  return (
    <>
      <section className="catalogue">
        <ShopIntro group={group} store={store} base={base} search={q.q} />
        <div ref={categoryBar} className="shopCategories" role="group" aria-label="Categories">
          {['', ...categories].map((category) => (
            <Link
              key={category}
              href={url({ category })}
              scroll={false}
              aria-current={(q.category || '') === category ? 'page' : undefined}
            >
              {category || 'All pieces'}
            </Link>
          ))}
        </div>
        <div className="shopTools">
          <button
            className="shopFilterButton"
            onClick={() => toggle(true)}
            aria-expanded={filtering}
            aria-haspopup="dialog"
          >
            <LuSlidersHorizontal /> Filters {active.length > 0 && <b>{active.length}</b>}
          </button>
          <span className="shopCount" role="status">
            {results.length} {results.length === 1 ? 'piece' : 'pieces'}
          </span>
          <form
            className="shopSearch"
            role="search"
            key={q.q || ''}
            onSubmit={(e) => {
              e.preventDefault()
              apply({ ...q, q: String(new FormData(e.currentTarget).get('q') || '') })
            }}
          >
            <button aria-label="Search collection">
              <LuSearch />
            </button>
            <input
              type="search"
              name="q"
              aria-label="Search this collection"
              defaultValue={q.q}
              placeholder="Search this collection"
            />
          </form>
          <label className="shopSort">
            <select
              name="sort"
              aria-label="Sort pieces"
              value={q.sort || ''}
              onChange={(e) => apply({ ...q, sort: e.target.value })}
            >
              <option value="">Newest first</option>
              <option value="low">Price, low to high</option>
              <option value="high">Price, high to low</option>
            </select>
            <LuChevronDown />
          </label>
          <div className="shopDensity" role="group" aria-label="Grid layout">
            <Link
              aria-label="Large photos"
              aria-current={roomy ? 'true' : undefined}
              href={url({ view: 'large' })}
              scroll={false}
            >
              <LuLayoutGrid />
            </Link>
            <Link
              aria-label="Compact grid"
              aria-current={!roomy ? 'true' : undefined}
              href={url({ view: '' })}
              scroll={false}
            >
              <LuGrid3X3 />
            </Link>
          </div>
        </div>
        {!!active.length && (
          <div className="shopApplied">
            {active.map((field) => {
              const value = field === 'min' || field === 'max' ? money(Number(q[field])) : q[field]
              return (
                <Link
                  className="shopTag"
                  aria-label={'Remove ' + labels[field] + ' ' + value}
                  key={field}
                  href={url({ [field]: '' })}
                  scroll={false}
                >
                  {labels[field]} · {value} <LuX />
                </Link>
              )
            })}
            <Link className="under" href={reset} scroll={false}>
              Clear all
            </Link>
          </div>
        )}
        {filtering && (
          <ShopFilters base={base} query={q} store={store} apply={apply} close={() => toggle(false)} />
        )}
      </section>
      {results.length ? (
        <Grid
          key={shopUrl(path, q)}
          title=""
          list={results.map((row) => row[0].offer)}
          results={results}
          query={q}
        />
      ) : (
        <section className="shopEmpty">
          <h2>{active.length ? 'No matching pieces' : 'No pieces available'}</h2>
          <p>
            {active.length ? 'Remove a filter or try a different search.' : 'Explore more from our boutiques.'}
          </p>
          <Link className="primary" href={active.length ? reset : '/shop'}>
            {active.length ? 'Clear filters' : 'Shop all'}
          </Link>
        </section>
      )}
    </>
  )
}
