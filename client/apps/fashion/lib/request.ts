import type { Receipt } from './shop'
export type Rate = { fee: number; baseFee: number; total: number; deliveryDaysMin: number; deliveryDaysMax: number }
type Result = Rate & {
  retryCheckout?: boolean
  products?: string[]
  groups?: import('../components/Orders').ShipmentGroup[]
  authorizationUrl?: string
  reference?: string
  proof?: string
  order?: Receipt
  orders?: Receipt[]
  signedIn?: boolean
}
export async function request(body: object): Promise<Result> {
  const response = await fetch('/api/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const result = await response.json()
  if (!response.ok) throw Error(result.error || 'Please retry.')
  return result
}
