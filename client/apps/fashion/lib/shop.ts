export type Slot = 'top' | 'bottom' | 'dress' | 'bag' | 'jewellery' | 'shoes'
export type Look = Partial<Record<Slot, string>>
export type Variant = { id: string; size: string; colour: string; price: number; stock: number; image?: string }
export type Offer = {
  logo?: string
  id: string
  product: string
  name: string
  category: string
  department: string
  slot: Slot
  brand: string
  store: string
  boutique: string
  location: string
  description: string
  images: string[]
  variants: Variant[]
  fabric?: string
  care?: string
  occasion?: string
}
export type Line = { offer: string; variant: string; qty: number; price: number }
export type Address = {
  firstName: string
  lastName: string
  email: string
  phone: string
  address: string
  city: string
  state: string
  zipCode: string
}
export type Receipt = {
  _id?: string
  note?: string
  orderNumber: string
  totalAmount: number
  status: string
  items?: { name: string; quantity: number; size?: string; product?: { name?: string }; sizeName?: string }[]
}
export const money = (n: number) => '₦' + n.toLocaleString('en-NG', { maximumFractionDigits: 2 })
export const keyOf = (l: Line) => l.offer + ':' + l.variant
export const available = (o: Offer) => o.variants.find((v) => v.stock > 0) ?? o.variants[0]
export function wear(current: Look, slot: Slot, id: string) {
  const next = { ...current, [slot]: id }
  if (slot === 'dress') {
    delete next.top
    delete next.bottom
  }
  if (slot === 'top' || slot === 'bottom') delete next.dress
  return next
}
export function addLines(current: Line[], items: Line[]) {
  const lines = new Map(current.map((l) => [keyOf(l), l]))
  for (const item of items) {
    if (
      typeof item.offer !== 'string' ||
      typeof item.variant !== 'string' ||
      !Number.isSafeInteger(item.qty) ||
      item.qty < 1
    )
      throw Error('Invalid bag quantity or selection.')
    const old = lines.get(keyOf(item))
    if (old && old.price !== item.price) throw Error('The price changed. Remove the old item and add it again.')
    lines.set(keyOf(item), { ...item, qty: (old?.qty ?? 0) + item.qty })
  }
  return Array.from(lines.values())
}
export function quote(lines: Line[], offers: Offer[]) {
  if (!lines.length || lines.length > 100) throw Error('Check your bag before continuing.')
  return addLines([], lines).reduce((total, l) => {
    const offer = offers.find((o) => o.id === l.offer)
    const v = offer?.variants.find((v) => v.id === l.variant)
    if (!v || !Number.isSafeInteger(l.qty) || l.qty < 1 || l.qty > v.stock)
      throw Error((offer?.name || 'An item') + ' is unavailable in this quantity. Please update your bag.')
    if (v.price !== l.price) throw Error(offer?.name + ' has changed price. Please reselect it.')
    return total + v.price * l.qty
  }, 0)
}
export function lookUrl(look: Look) {
  const params = new URLSearchParams()
  for (const key of ['top', 'bottom', 'dress', 'bag', 'jewellery', 'shoes'] as const) {
    const id = look[key]
    if (id) params.set(key, id)
  }
  return '/fitting-room' + (params.size ? '?' + params.toString() : '')
}
export const brand = process.env.NEXT_PUBLIC_FASHION_NAME || 'Arcetrix Fashion'
