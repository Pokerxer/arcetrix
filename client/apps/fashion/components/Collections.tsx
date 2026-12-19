import Link from 'next/link'
import { Departments } from './Departments'
import { Grid, Boutiques } from './Catalogue'
import { useShop } from './useShop'

export function Collections() {
  const { offers, recent, find } = useShop()
  const categories = new Set(
    offers
      .filter((o) => o.variants.some((v) => v.stock > 0))
      .map((o) => o.category)
      .filter(Boolean),
  )
  return (
    <>
      <Departments />
      {!!categories.size && (
        <div className="categories" role="group" aria-label="Shop by category">
          <span>All departments</span>
          {Array.from(categories).map((category) => (
            <Link key={category} href={'/shop?category=' + encodeURIComponent(category)}>
              {category}
            </Link>
          ))}
        </div>
      )}
      <Boutiques />
      {recent.length > 0 && <Grid title="Recently viewed" list={recent.flatMap((id) => find(id) || [])} />}
    </>
  )
}
