import { useMemo } from 'react'
import { useShop } from './useShop'
import { useHomeMotion } from './useHomeMotion'
import { Campaign } from './Campaign'
import { Arrivals } from './Arrivals'
import { Collections } from './Collections'
import { curate } from '../lib/merchandising'

export function Home() {
  const { offers } = useShop()
  const root = useHomeMotion()
  const pieces = useMemo(
    () =>
      curate(offers, '')
        .slice(0, 3)
        .map((entry) => entry.offer),
    [offers],
  )
  if (!pieces.length)
    return (
      <section>
        <h1>New collections coming soon</h1>
        <p>Our boutiques are preparing their next releases.</p>
      </section>
    )
  return (
    <div className="storefront" ref={root}>
      <Campaign pieces={pieces} />
      <Arrivals />
      <Collections />
    </div>
  )
}
