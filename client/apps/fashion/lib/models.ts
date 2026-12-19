import type { Look, Offer } from './shop'

export const models = ['Female', 'Male', 'Kids'] as const
export type Model = (typeof models)[number]
export type Profile = { size: string; height: number }
const adults = ['S', 'M', 'L', 'XL']
export const limits = {
  Female: { sizes: adults, min: 140, max: 205, height: 170 },
  Male: { sizes: adults, min: 140, max: 210, height: 180 },
  Kids: { sizes: ['4Y', '7Y', '10Y'], min: 90, max: 165, height: 125 },
}
export function profile(model: Model, values?: Partial<Profile>): Profile {
  const { sizes, min, max, height } = limits[model]
  const cm = values?.height
  return {
    size: values?.size && sizes.includes(values.size) ? values.size : sizes[1],
    height:
      typeof cm === 'number' && Number.isFinite(cm) ? Math.max(min, Math.min(max, Math.round(cm))) : height,
  }
}
// Keep smaller figures legible on phones and reserve room above taller ones.
export const scaleFor = (cm: number) => 1 - (210 - cm) / 340
export function modelFor(o: Offer): Model | undefined {
  if (o.department === 'Kids') return 'Kids'
  if (o.department === 'Men') return 'Male'
  if (o.department === 'Women') return 'Female'
}
export function fits(o: Offer, model: Model) {
  const group = modelFor(o)
  return group ? group === model : model !== 'Kids'
}
export const tops = ['ivory', 'wine', 'sky']
export const bottoms = ['black', 'satin', 'denim']
export function demoLooks(model: Model): Look[] {
  if (model === 'Kids') return [{ top: 'stripe', bottom: 'chinos' }, { dress: 'smock' }]
  if (model === 'Male')
    return [
      { top: 'camp', bottom: 'linen' },
      { top: 'oxford', bottom: 'linen' },
    ]
  return [...tops.flatMap((top) => bottoms.map((bottom) => ({ top, bottom }))), { dress: 'column' }]
}
export function modelPhoto(look: Look, model: Model, size: string) {
  if (!limits[model].sizes.includes(size)) return
  const i = demoLooks(model).findIndex(
    (l) => l.top === look.top && l.bottom === look.bottom && l.dress === look.dress,
  )
  if (i < 0) return
  if (model === 'Female' && size === 'S') return '/studio/' + (i === 9 ? 'evening' : 'look' + i) + '.webp'
  return '/studio/' + model.toLowerCase() + '-' + size + '-' + i + '.webp'
}
