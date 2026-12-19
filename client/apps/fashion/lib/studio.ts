import { available, type Look, type Offer, wear } from './shop'
import { demoLooks, fits, limits, modelFor, modelPhoto, models, profile, type Model } from './models'

export type Capsule = { image: string; pieces: { offer: string; colour: string }[]; model: Model; size: string }
export function liveLooks(offers: Offer[], raw?: string): Capsule[] {
  if (!raw) return []
  try {
    const entries: Capsule[] = JSON.parse(raw)
    return entries.flatMap((entry) => {
      if (!/^https:\/\//.test(entry.image) || ![1, 2].includes(entry.pieces.length)) return []
      const items = entry.pieces.flatMap((p) => {
        const offer = offers.find((o) => o.id === p.offer)
        return offer?.variants.some((v) => v.colour === p.colour && v.stock > 0) ? [offer] : []
      })
      if (items.length !== entry.pieces.length) return []
      const slots = items.map((o) => o.slot)
      if (slots.length === 1 ? slots[0] !== 'dress' : !slots.includes('top') || !slots.includes('bottom'))
        return []
      const model = entry.model ?? items.map(modelFor).find(Boolean) ?? 'Female'
      if (!models.includes(model) || items.some((o) => !fits(o, model))) return []
      const size = entry.size ?? profile(model).size
      return limits[model].sizes.includes(size) ? [{ ...entry, model, size }] : []
    })
  } catch {
    return []
  }
}

export function photo(
  look: Look,
  offers: Offer[],
  choices: Record<string, string>,
  capsules: Capsule[],
  demo: boolean,
  model: Model,
  size: string,
) {
  if (demo) return modelPhoto(look, model, size)
  const items = [look.top, look.bottom, look.dress].filter(Boolean)
  return capsules.find(
    (c) =>
      c.model === model &&
      c.size === size &&
      c.pieces.length === items.length &&
      c.pieces.every((p) => {
        const offer = offers.find((o) => o.id === p.offer)
        if (!offer || !items.includes(offer.id)) return false
        const selected = offer.variants.find((v) => v.id === choices[offer.id]) || available(offer)
        return selected.colour === p.colour
      }),
  )?.image
}

export function wardrobe(offers: Offer[], capsules: Capsule[], demo: boolean) {
  function identify(look: Look, fallback: Model) {
    for (const id of [look.dress, look.top, look.bottom, ...Object.values(look)]) {
      const item = offers.find((o) => o.id === id)
      if (item && modelFor(item)) return modelFor(item)!
    }
    return fallback
  }
  function matching(look: Look, model: Model) {
    const next: Look = {}
    for (const o of offers) if (look[o.slot] === o.id && fits(o, model)) next[o.slot] = o.id
    if (next.dress) {
      delete next.top
      delete next.bottom
    }
    return next
  }
  function initial(model: Model, size: string): Look {
    if (demo) return demoLooks(model)[0]
    const options = capsules.filter((c) => c.model === model)
    const capsule = options.find((c) => c.size === size) || options[0]
    const rack = offers.filter(
      (o) => fits(o, model) && (!capsule || capsule.pieces.some((p) => p.offer === o.id)),
    )
    const top = rack.find((o) => o.slot === 'top'),
      bottom = rack.find((o) => o.slot === 'bottom')
    const dress = rack.find((o) => o.slot === 'dress')
    if ((!top || !bottom) && dress) return { dress: dress.id }
    if (top && bottom) return { top: top.id, bottom: bottom.id }
    return rack[0] ? { [rack[0].slot]: rack[0].id } : {}
  }
  function complete(look: Look, model: Model) {
    if (!demo || look.dress) return look
    return { ...demoLooks(model)[0], ...look }
  }
  function change(look: Look, model: Model, item: Offer) {
    return complete(wear(look, item.slot, item.id), model)
  }
  return { identify, matching, initial, complete, change }
}
