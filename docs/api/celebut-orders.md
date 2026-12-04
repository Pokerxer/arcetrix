# Celebut order integration

Use the catalogue to display products and the selected size's current NGN price.
The order API uses a separate bearer key issued by DrinksHarbour. The base path
is `/api/partners/v1/celebut`. The [OpenAPI definition](celebut-catalogue.openapi.json) describes the request, response and callback schemas.

## Submit a purchase

Send `POST /orders` from Celebut's backend after confirming the customer's
payment. Supply the effective price in kobo for the selected size and quantity.

```json
{
  "reference": "CB-GIFT-1034",
  "customerPaymentReference": "CB-PAY-1034",
  "ageVerified": true,
  "items": [
    {
      "productId": "674f10000000000000000001",
      "sizeId": "674f10000000000000000002",
      "quantity": 6,
      "unitPriceMinor": 1720000
    }
  ],
  "recipient": {
    "fullName": "Example Recipient",
    "phone": "+2348000000000",
    "addressLine1": "1 Example Street",
    "city": "Abuja",
    "state": "FCT"
  },
  "giftMessage": "Happy birthday"
}
```

A new order returns 201. A retry with the same reference and equivalent details
returns 200 with the existing order. A changed payload under the same reference,
unavailable quantity, or changed price returns 409. Check the catalogue again
and reconcile the Celebut purchase before resubmitting. Invalid inputs return 400.
Each size offer may appear once. The order number identifies the accepted
reservation and is safe to persist on the Celebut order.

## Read progress

Use `GET /orders/<orderNumber>` with the order key. Both endpoints return
`{ "success": true, "data": { ... } }` with the Celebut reference, DrinksHarbour
order number, merchandise total in kobo, currency, last update, order status,
fulfilment states and settlement status. Poll this endpoint to update the Celebut
customer view. The merchandise total excludes separately arranged delivery and
Celebut's own markup.

## Status values

| Field | Values |
| --- | --- |
| `status` | `pending`, `confirmed`, `processing`, `partially_shipped`, `shipped`, `delivered`, `cancelled`, `refunded`. New orders start as `confirmed`. |
| `fulfillment[]` | Distinct seller states: `pending`, `processing`, `shipped`, `delivered`, `cancelled`. Empty until a seller queue is assigned. |
| `settlementStatus` | `pending`, `paid`, `failed`, `refunded`, `partially_refunded`. Tracks Celebut's payment to DrinksHarbour. |

The `orderNumber` is `CB-` followed by 32 hex characters derived from the Celebut reference, so a retry always returns the same number.

## Order errors

Errors return `{ "success": false, "message": "..." }`. Use the status code for handling and log the message.

| Status | When | What to do |
| --- | --- | --- |
| 400 | Malformed body, field outside its limit, duplicate size line, or `ageVerified` not `true` for an alcoholic item | Fix the request. Do not retry unchanged. |
| 401 | Missing or wrong order key, or the catalogue key was used | Check the credential. |
| 404 | `GET` for an unknown order number | Check the stored order number. |
| 409 | Reference reused with different details; product outside the feed; size unavailable or not part of that product; quantity outside the current bounds; price changed; checkout warehouse changed | Refresh the product, reconcile the Celebut purchase, then resubmit. A changed purchase needs a new reference. |
| 429 | Request limit reached | Wait for `Retry-After` or `RateLimit-Reset` seconds. |
| 500 / 503 | Temporary fault, or the integration is not activated | Retry the same request with the same reference and backoff. |

## Rate limits

Requests share a per-IP limit of about 100 requests per 15 minutes. Responses carry `RateLimit-Limit`, `RateLimit-Remaining` and `RateLimit-Reset`. A full catalogue import of 250 products at `limit=100` needs three requests. Prefer status callbacks to polling; when polling, read only open orders and space reads at least a minute apart.

## Verify a status callback

Each callback is a `POST` with this body.

```json
{
  "type": "order.updated",
  "eventId": "CB-0123456789abcdef0123456789abcdef:2026-12-03T09:00:00.000Z",
  "data": {
    "reference": "CB-GIFT-1034",
    "orderNumber": "CB-0123456789abcdef0123456789abcdef",
    "status": "processing",
    "...": "same fields as GET /orders/{orderNumber}"
  }
}
```

Respond with any 2xx within 4 seconds. Redirects, timeouts and non-2xx responses are retried no sooner than five minutes later. Verify before parsing:

```js
const { createHmac, timingSafeEqual } = require('node:crypto');

function verify(rawBody, headers, secret, toleranceSeconds = 300) {
  const timestamp = headers['x-dh-timestamp'];
  const signature = headers['x-dh-signature'] || '';
  if (!/^\d+$/.test(timestamp || '') ||
      Math.abs(Date.now() / 1000 - Number(timestamp)) > toleranceSeconds) return false;
  const expected = createHmac('sha256', secret)
    .update(timestamp + '.' + rawBody)
    .digest('hex');
  return signature.length === expected.length &&
    timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}
```

Compute the signature over the raw request bytes, before any JSON parsing.

## DrinksHarbour operations

Accepted orders appear under the **Celebut** source filter and raise an operations
email. The order keeps the customer's Celebut payment reference and starts with a
pending DrinksHarbour settlement. After confirming the full bank receipt, platform
staff enter the reference and amount in the order's payment panel. With managed
merchant fulfilment enabled, settlement assigns the warehouse groups to their
merchant queues. Existing dispatch controls require settlement to clear first.

## Configuration

Set a distinct `CELEBUT_ORDERS_KEY_SHA256` using the catalogue key's format,
and configure `CELEBUT_OPERATIONS_EMAIL` or `ADMIN_EMAIL`. On a long-running
server the existing integration job sweeps pending alerts. For serverless
hosting, configure a scheduled caller to send `POST /retry-alerts` using
`CELEBUT_ALERT_WORKER_SECRET` as its bearer key.

## Receive status callbacks

Set a fixed HTTPS endpoint in `CELEBUT_STATUS_WEBHOOK_URL` and arrange the
shared `CELEBUT_STATUS_WEBHOOK_SECRET` with DrinksHarbour. The worker sends
`order.updated` events with an `eventId` and the same data as the status endpoint.
It signs the raw body as hex HMAC-SHA256 over `X-DH-Timestamp + "." + rawBody`.
Verify the `X-DH-Signature` with a constant-time comparison and check the Unix
timestamp before processing. Deduplicate by event ID, use `data.updatedAt` to
ignore older snapshots, and respond with 2xx after accepting the event. The
worker retries unsuccessful delivery. It can combine intermediate states into
the latest snapshot, and the status endpoint remains available for reconciliation.

Settlement recording currently accepts one full, verified transfer per order.
Track any prepaid credit or partial receipt in the existing reconciliation
process until it covers the full amount. Before enabling the partner key, apply
the Order indexes, including the unique Celebut settlement reference index,
and confirm managed merchant fulfilment is enabled for independent shop queues.
