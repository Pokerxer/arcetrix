import { NextRequest, NextResponse } from 'next/server'
import { catalogue, core, demo } from '../../../lib/core'
import { quote, addLines, type Receipt, type Address, type Line } from '../../../lib/shop'
import { createHmac, timingSafeEqual } from 'node:crypto'
type Rate = { fee: number; baseFee: number; deliveryDaysMin: number; deliveryDaysMax: number }
type Input = {
  products?: string[]
  orderId: string
  action: string
  address: Address
  lines: Line[]
  key: string
  total: number
  reference: string
  proof: string
  contact: string
  orderReference: string
  email: string
  password: string
  decline?: boolean
  fee: number
  baseFee: number
}
function sign(data: Input) {
  const secret = process.env.FASHION_CHECKOUT_SECRET
  if (!secret || secret.length < 32) throw Error('Online payments are not configured.')
  return createHmac('sha256', secret)
    .update(
      JSON.stringify([
        data.key,
        data.address,
        data.lines,
        data.total,
        data.reference,
        data.fee,
        data.baseFee,
        data.products,
      ]),
    )
    .digest('hex')
}
const json = NextResponse.json
export async function POST(req: NextRequest) {
  try {
    if (
      !req.headers.get('content-type')?.startsWith('application/json') ||
      req.headers.get('sec-fetch-site') === 'cross-site'
    )
      return json({ error: 'Invalid request' }, { status: 403 })
    const data: Input = await req.json()
    const { action, address, key, reference } = data
    const token = req.cookies.get('fashion-session')?.value
    if (action === 'logout') {
      const r = json({ ok: true })
      r.cookies.delete('fashion-session')
      return r
    }
    if (!demo && action === 'login') {
      const session = await core<{ token?: string; user: { role: string } }>('/users/login', {
        email: data.email,
        password: data.password,
      })
      if (!session.token || session.user.role !== 'customer')
        throw Error('Use a customer account without a pending verification step.')
      const response = json({ ok: true })
      response.cookies.set('fashion-session', session.token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: req.nextUrl.protocol === 'https:',
        path: '/',
        maxAge: 900,
      })
      return response
    }
    if (!demo && action === 'history') {
      if (!token) return json({ signedIn: false })
      const history = await core<{ orders: Receipt[] }>('/orders/my-orders', undefined, undefined, token)
      return json({
        signedIn: true,
        orders: history.orders.map(({ _id, orderNumber, totalAmount, status, items }) => ({
          _id,
          orderNumber,
          totalAmount,
          status,
          items: items?.map((item) => ({
            name: item.product?.name || item.name || 'Piece',
            size: item.sizeName,
            quantity: item.quantity,
          })),
        })),
      })
    }
    if (!demo && action === 'shipments' && token && /^[0-9a-f]{24}$/i.test(data.orderId)) {
      return json(await core('/customer-shipments/' + data.orderId, undefined, undefined, token))
    }
    if (!demo && action === 'track') {
      return json(await core('/orders/track', { orderReference: data.orderReference, contact: data.contact }))
    }
    if (
      !['quote', 'pay', 'verify'].includes(action) ||
      !Array.isArray(data.lines) ||
      !data.lines.length ||
      data.lines.length > 100
    )
      throw Error('Invalid checkout.')
    if (!demo && action === 'verify') {
      if (typeof data.proof !== 'string' || data.proof.length !== 64) throw Error('Invalid proof.')
      const proof = Buffer.from(data.proof)
      const expected = Buffer.from(sign(data))
      if (proof.length !== expected.length || !timingSafeEqual(proof, expected))
        throw Error('The payment session could not be verified.')
    }
    if (
      !address ||
      Object.values(address).some((v) => typeof v !== 'string' || !v.trim() || v.length > 180) ||
      !address.city ||
      !address.state
    )
      throw Error('Complete your delivery details.')
    const { firstName, lastName, email, phone, city, state, zipCode } = address
    if (
      !firstName ||
      !lastName ||
      !zipCode ||
      !address.address ||
      !/^\S+@\S+\.\S+$/.test(email) ||
      !/^(\+234|0)[789][01]\d{8}$/.test(phone) ||
      firstName.length > 50 ||
      lastName.length > 50
    )
      throw Error('Check your name, address, email and Nigerian phone number.')
    const lines = addLines([], data.lines)
    // A completed order may have consumed the last unit. Replay the signed
    // selection through Core's checkout recovery before checking live stock again.
    const replay = !demo && action === 'verify'
    const offers = replay ? [] : await catalogue()
    const subtotal = replay ? lines.reduce((sum, l) => sum + l.price * l.qty, 0) : quote(lines, offers)
    const products = replay ? data.products! : lines.map((l) => offers.find((o) => o.id === l.offer)!.product)
    const items = lines.map((l, i) => ({
      subProductId: l.offer,
      sizeId: l.variant,
      productId: products[i],
      quantity: l.qty,
      price: l.price,
    }))
    const shipping = { address: address.address, city, state, lga: city, zipCode, country: 'Nigeria' }
    const customer = { firstName, lastName, email, phone }
    const rate = demo
      ? {
          fee: 2500 * new Set(lines.map((l) => offers.find((o) => o.id === l.offer)!.store)).size,
          baseFee: 0,
          deliveryDaysMin: 1,
          deliveryDaysMax: 3,
        }
      : action === 'verify'
        ? { fee: data.fee, baseFee: data.baseFee }
        : await core<Rate>(
            '/shipping/estimate?checkout=true',
            { items, destination: { state, lga: city }, option: 'doorstep' },
            undefined,
            token,
          )
    const { fee, baseFee = fee } = rate
    const total = Math.round((subtotal + fee) * 100) / 100
    if (action === 'quote') return json({ ...rate, total })
    if (
      !key ||
      !/^[0-9a-f-]{36}$/.test(key) ||
      data.total !== total ||
      data.fee !== fee ||
      data.baseFee !== baseFee
    )
      throw Error('Your quote has changed. Review delivery again.')
    if (demo) {
      if (data.decline) throw Error('Test payment declined. You can retry without losing your bag.')
      return json({
        order: {
          orderNumber: 'AF-' + key.slice(0, 8).toUpperCase(),
          totalAmount: total,
          status: 'Preview confirmed',
          items: items.map((i) => ({
            name: offers.find((o) => o.id === i.subProductId)!.name,
            quantity: i.quantity,
          })),
        },
      })
    }
    if (
      !process.env.FASHION_ORIGIN ||
      process.env.FASHION_ORIGIN !== req.headers.get('origin') ||
      (!replay && process.env.FASHION_PAYMENTS !== 'enabled')
    )
      throw Error('Online payments are not enabled for this storefront.')
    const order = {
      items,
      subtotal,
      total,
      customer,
      shipping,
      shippingFee: fee,
      shippingInfo: { baseFee, option: 'doorstep', source: 'parcel' },
    }
    if (action === 'pay') {
      sign(data)
      const charge = await core<{ reference: string; authorizationUrl: string }>(
        '/payments/korapay/initialize',
        {
          checkout: order,
          amount: total,
          email,
          metadata: { customerName: firstName + ' ' + lastName, customerPhone: phone },
        },
        key,
        token,
      )
      if (new URL(charge.authorizationUrl).protocol !== 'https:') throw Error('Invalid payment link.')
      return json({ ...charge, products, proof: sign({ ...data, products, reference: charge.reference }) })
    }
    const receipt = await core<{ reference: string; paymentMethod: string; amount: number }>(
      '/payments/korapay/verify/' + encodeURIComponent(reference),
      undefined,
      key,
      token,
    )
    if (receipt.reference !== reference || Number(receipt.amount) !== total)
      throw Error('Payment is pending verification.')
    // Core resolves the method from the verified channel. Keep the request
    // identical if Core returns a stored receipt without the original method.
    const result = await core<{ order: Receipt }>(
      '/orders',
      {
        ...order,
        paymentMethod: 'bank_transfer',
        paymentDetails: { method: 'korapay', reference, transactionId: reference, amount: total },
      },
      key,
      token,
    )
    return json({ order: result.order })
  } catch (e) {
    if (e instanceof Error && e.name === 'UnpaidCheckout') return json({ retryCheckout: true })
    return json({ error: e instanceof Error ? e.message : 'Please retry.' }, { status: 400 })
  }
}
