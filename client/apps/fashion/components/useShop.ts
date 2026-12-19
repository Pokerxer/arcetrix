'use client'
import { createContext, useContext, useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { addLines, quote, wear, type Offer, type Line, type Look, type Receipt } from '../lib/shop'
import { wardrobe, type Capsule } from '../lib/studio'
import { models, profile, modelFor, type Model, type Profile } from '../lib/models'
type Outfit = { model: Model; look: Look }
type State = {
  model: Model
  profiles: Partial<Record<Model, Profile>>
  wardrobes: Partial<Record<Model, Look>>
  lines: Line[]
  saved: string[]
  looks: Look[]
  orders: Receipt[]
  recent: string[]
  look: Look
  choices: Record<string, string>
}
const empty: State = {
  model: 'Female',
  profiles: {},
  wardrobes: {},
  lines: [],
  saved: [],
  looks: [],
  orders: [],
  recent: [],
  look: {},
  choices: {},
}
export function useStore(offers: Offer[], demo: boolean, capsules: Capsule[]) {
  const [data, set] = useState(empty)
  const [loaded, ready] = useState(false)
  const [previousLooks, history] = useState<Outfit[]>([])
  const [preview, previewVariant] = useState<string>()
  const [panel, open] = useState('')
  const [note, say] = useState('')
  const router = useRouter()
  const storage = 'af:v1:' + (demo ? 'studio' : 'core')
  const path = usePathname()
  const find = (id?: string) => offers.find((o) => o.id === id)
  const update = (patch: Partial<State>) => set((d) => ({ ...d, ...patch }))
  const room = wardrobe(offers, capsules, demo)
  useEffect(() => {
    let saved: Partial<State> = {}
    try {
      saved = JSON.parse(localStorage.getItem(storage) || '{}') || {}
    } catch {}
    const query = new URLSearchParams(location.search)
    let look: Look = {}
    if (path === '/fitting-room') {
      for (const o of offers) if (query.get(o.slot) === o.id) look = wear(look, o.slot, o.id)
    }
    if (!Object.keys(look).length) look = saved.look || {}
    const preferred =
      models.find((m) => m === saved.model) ??
      capsules[0]?.model ??
      (offers[0] && modelFor(offers[0])) ??
      'Female'
    const model = room.identify(look, preferred)
    look = room.matching(look, model)
    if (!Object.keys(look).length) look = room.initial(model, profile(model, saved.profiles?.[model]).size)
    set({ ...empty, ...saved, model, look: room.complete(look, model) })
    ready(true)
  }, [storage])
  useEffect(() => {
    if (loaded)
      try {
        localStorage.setItem(storage, JSON.stringify(data))
      } catch {}
  }, [loaded, data, storage])
  useEffect(() => {
    open('')
  }, [path])
  useEffect(() => {
    if (note) {
      const t = setTimeout(() => say(''), 3600)
      return () => clearTimeout(t)
    }
  }, [note])
  const model = data.model
  const settings = (key: Model) => profile(key, data.profiles?.[key])
  const fit = settings(model)
  const reset = (key: Model) => room.initial(key, settings(key).size)
  const look = loaded ? data.look : demo ? reset(model) : data.look
  function adjust(values: Partial<Profile>) {
    update({ profiles: { ...data.profiles, [model]: profile(model, { ...fit, ...values }) } })
  }
  function restore(target: Model) {
    const cached = room.matching(data.wardrobes?.[target] || {}, target)
    return Object.keys(cached).length ? room.complete(cached, target) : reset(target)
  }
  function apply(next: Outfit) {
    update({ ...next, wardrobes: { ...data.wardrobes, [model]: look } })
  }
  function replaceLook(next: Look, target = room.identify(next, model)) {
    history((prev) => [...prev.slice(-8), { look, model }])
    apply({ model: target, look: room.complete(room.matching(next, target), target) })
  }
  function switchModel(target: Model) {
    if (target !== model) replaceLook(restore(target), target)
  }
  function undoLook() {
    apply(previousLooks.at(-1) || { model, look: reset(model) })
    history((prev) => prev.slice(0, -1))
  }
  function choose(o: Offer) {
    const target = modelFor(o) || (model === 'Kids' ? 'Female' : model)
    replaceLook(room.change(target === model ? look : restore(target), target, o), target)
  }
  function tryItem(o: Offer) {
    const changed = look[o.slot] !== o.id
    if (changed) choose(o)
    open('')
    if (path !== '/fitting-room') router.push('/fitting-room')
    if (changed) say(['bag', 'shoes', 'jewellery'].includes(o.slot) ? 'Added to your look' : 'Look updated')
  }
  function inspect(id: string, variant?: string) {
    previewVariant(variant)
    update({ recent: [id, ...data.recent.filter((x) => x !== id)].slice(0, 8) })
    open('product:' + id)
  }
  function add(lines: Line[]) {
    try {
      const next = addLines(data.lines, lines)
      quote(next, offers)
      update({ lines: next })
      open('bag')
    } catch (e) {
      say((e as Error).message)
    }
  }
  function save(id: string) {
    const saved = data.saved.includes(id) ? data.saved.filter((i) => i !== id) : [...data.saved, id]
    update({ saved })
    say(saved.includes(id) ? 'Saved to favourites' : 'Removed from favourites')
  }
  return {
    ...data,
    look,
    replaceLook,
    switchModel,
    adjust,
    fit,
    choose,
    undoLook,
    offers,
    capsules,
    demo,
    find,
    loaded,
    open,
    panel,
    preview,
    note,
    say,
    update,
    tryItem,
    inspect,
    add,
    save,
  }
}
export const Store = createContext<ReturnType<typeof useStore> | null>(null)
export const useShop = () => useContext(Store)!
