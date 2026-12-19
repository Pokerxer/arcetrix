import { cache } from 'react'
import { samples } from './sample'
import type { Offer } from './shop'
export const demo =
  process.env.FASHION_DEMO === 'true' || (!process.env.CORE_API_URL && process.env.NODE_ENV === 'development')
export async function core<T>(path: string, body?: unknown, key?: string, token?: string) {
  if (!process.env.CORE_API_URL) throw Error('The boutique catalogue is not connected yet.')
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = 'Bearer ' + token
  if (key) headers['Idempotency-Key'] = key
  if (process.env.FASHION_ORIGIN) headers.Origin = process.env.FASHION_ORIGIN
  const res = await fetch(process.env.CORE_API_URL.replace(/\/$/, '') + path, {
    headers,
    cache: 'no-store',
    method: body ? 'POST' : 'GET',
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(25000),
  })
  const result = await res.json()
  if (path.startsWith('/payments/korapay/verify/') && result.retryCheckout === true && !res.ok)
    throw Object.assign(Error('Payment link ended'), { name: 'UnpaidCheckout' })
  if (!res.ok || !result.success)
    throw Error(
      res.status >= 500
        ? 'Core is temporarily unavailable. Please try again.'
        : result.message || 'Please check your details.',
    )
  return result.data as T
}
export async function catalogue(): Promise<Offer[]> {
  if (demo) return samples
  const live = await core<Offer[]>('/fashion/catalogue')
  return live.map((o) => ({
    ...o,
    images: o.images.length ? o.images : [o.variants.find((v) => v.image)?.image || '/placeholder.svg'],
  }))
}

// Deduplicate layout, metadata and product reads within a server render.
export const storefront = cache(async () => catalogue().catch(() => null))
