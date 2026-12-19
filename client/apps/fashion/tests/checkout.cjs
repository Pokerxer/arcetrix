// Run after next build. Exercise the built route without opening a network port.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { NextRequest } = require('next/server')
const origin = 'https://fashion.example'
Object.assign(process.env, {
  FASHION_DEMO: 'false',
  CORE_API_URL: 'https://core.example/api',
  FASHION_ORIGIN: origin,
  FASHION_CHECKOUT_SECRET: 'test-only-not-for-real-use'.repeat(3),
  FASHION_PAYMENTS: 'enabled',
})
const { POST } = require('../.next/server/app/api/checkout/route.js').routeModule.userland
const address = {
  firstName: 'Demo',
  lastName: 'Shopper',
  email: 'ada@example.com',
  phone: '08000000000',
  state: 'Abuja',
  city: 'Garki',
  address: '1 Sample Road',
  zipCode: '900001',
}
const lines = ['top', 'bottom'].map((offer, i) => ({ offer, variant: offer + i, price: 1000 + i, qty: 1 }))
const data = { address, lines, key: crypto.randomUUID() }
const offers = lines.map((l, i) => ({
  store: 's' + i,
  images: [],
  id: l.offer,
  product: 'p' + i,
  variants: [{ id: l.variant, price: l.price, stock: 1 }],
}))
async function post(body) {
  const r = await POST(
    new NextRequest(origin + '/api/checkout', {
      method: 'POST',
      headers: { origin, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  )
  return r.json()
}
test('two stores, authoritative quote, changed price, payment proof and retry', async (t) => {
  let created = 0,
    closed = false
  const order = { orderNumber: 'AF-1111', totalAmount: 2501, status: 'confirmed' }
  t.mock.method(global, 'fetch', async (url, options) => {
    const path = new URL(url).pathname.slice(4)
    const body = options.body && JSON.parse(options.body)
    function ok(data) {
      return Response.json({ success: true, data })
    }
    if (path === '/fashion/catalogue') return ok(offers)
    if (path === '/shipping/estimate')
      return ok({ fee: 500, baseFee: 500, deliveryDaysMin: 1, deliveryDaysMax: 2 })
    assert.equal(options.headers['Idempotency-Key'], data.key)
    if (path === '/payments/korapay/initialize') {
      assert.equal(body.amount, 2501)
      assert.deepEqual(
        body.checkout.items.map((x) => x.productId),
        ['p0', 'p1'],
      )
      return ok({ reference: 'ref', authorizationUrl: 'https://gateway.example/pay' })
    }
    if (path === '/payments/korapay/verify/ref' && closed)
      return Response.json({ retryCheckout: true, message: 'Payment expired', success: false }, { status: 400 })
    if (path === '/payments/korapay/verify/ref')
      return ok({ reference: 'ref', amount: 2501, paymentMethod: 'card' })
    if (path === '/orders') {
      assert.equal(body.paymentDetails.reference, 'ref')
      assert.equal(body.items[0].tenantId, undefined)
      assert.equal(body.items[1].sizeId, 'bottom1')
      created++
      return ok({ order })
    }
    throw Error(path)
  })
  const rate = await post({ ...data, action: 'quote' })
  assert.equal(rate.total, 2501, rate.error)
  const payment = { ...data, ...rate, action: 'pay' }
  offers[1].variants[0].price++
  assert.match((await post(payment)).error, /price/)
  offers[1].variants[0].price--
  const init = await post(payment)
  assert.equal(init.reference, 'ref', init.error)
  const verify = { ...payment, ...init, action: 'verify' }
  assert.match((await post({ ...verify, total: 1 })).error, /verified/)
  assert.equal(created, 0)
  assert.match((await post({ ...verify, products: ['other', 'p1'] })).error, /verified/)
  closed = true
  assert.equal((await post(verify)).retryCheckout, true)
  closed = false
  assert.equal(created, 0)
  assert.deepEqual((await post(verify)).order, order)
  offers[0].variants[0].stock = 0
  assert.deepEqual((await post(verify)).order, order)
  assert.equal(created, 2) // Both use the same Core idempotency key.
})
