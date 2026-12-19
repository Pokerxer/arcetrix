import type { Offer, Slot } from './shop'
import { demoLooks, modelPhoto, profile } from './models'
const editorial: Record<string, string[]> = {
  mini: ['edit-objects'],
  gold: ['edit-objects'],
  camp: ['edit-men', 'edit-linen'],
  linen: ['edit-men', 'edit-linen'],
  ivory: ['edit-women'],
  black: ['edit-women'],
  wine: ['editorial'],
  satin: ['editorial'],
  stripe: ['edit-kids'],
  smock: ['edit-kids'],
  chinos: ['edit-kids'],
}
const studios = [
  ['ora', 'Ora Studio', 'Abuja'],
  ['line', 'Line & Form', 'Lagos'],
  ['muse', 'Muse Objects', 'Abuja'],
]
export function piece(
  id: string,
  name: string,
  slot: Slot,
  category: string,
  price: number,
  colour: string,
  studio: number,
  fabric: string,
  description: string,
  occasion: string,
  department = 'Women',
): Offer {
  const [store, boutique, location] = studios[studio]
  const sizes =
    department === 'Kids'
      ? slot === 'shoes'
        ? ['EU 27', 'EU 30', 'EU 33', 'EU 36']
        : ['2–3Y', '4–5Y', '6–7Y', '8–9Y', '10–11Y']
      : slot === 'shoes'
        ? Array.from({ length: 6 }, (_, i) => 'EU ' + (i + (department === 'Men' ? 40 : 36)))
        : slot === 'bag' || slot === 'jewellery'
          ? ['One size']
          : id === 'denim' || id === 'linen'
            ? ['W26', 'W28', 'W30', 'W32', 'W34', 'W36']
            : ['XS', 'S', 'M', 'L', 'XL']
  const model = department === 'Kids' ? 'Kids' : department === 'Men' ? 'Male' : 'Female'
  const outfits = demoLooks(model).filter((look) => look[slot] === id)
  const photos = outfits.flatMap((look) => modelPhoto(look, model, profile(model).size) || [])
  const campaign = (editorial[id] || []).map((name) => '/studio/' + name + '.webp')
  return {
    id,
    product: id,
    store,
    boutique,
    location,
    name,
    brand: boutique,
    department,
    category,
    slot,
    description,
    fabric,
    occasion,
    care: ['bag', 'shoes', 'jewellery'].includes(slot)
      ? 'Wipe gently with a dry cloth. Store away from sunlight.'
      : 'Follow garment label. Wash with similar colours.',
    images: ['/studio/' + id + '.webp', ...photos, ...campaign],
    variants: sizes.map((size, i) => ({
      id: id + '-' + i,
      size,
      colour,
      price,
      stock: i === 4 && department !== 'Kids' ? 0 : i + 2,
    })),
  }
}
