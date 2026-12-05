import { checkoutServices } from "@/lib/checkout/config";
import { checkoutFailure, checkoutJson, checkoutResponse } from "@/lib/checkout/http";
import { validWebhookSignature } from "@/lib/checkout/kora";
import { CheckoutError, isArcetrixReference, reconcile } from "@/lib/checkout/service";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const { secret, store, provider } = checkoutServices();
    const event = await checkoutJson(request);
    if (!validWebhookSignature(event.data, request.headers.get("x-korapay-signature"), secret)) {
      throw new CheckoutError(401, "Invalid payment signature.");
    }
    const data = event.data as Record<string, unknown>;
    const reference = data.reference;
    if (!isArcetrixReference(reference) || !["charge.success", "charge.failed", "charge.expired"].includes(String(event.event))) {
      return checkoutResponse({ accepted: true });
    }
    const payment = await reconcile(store, provider, reference);
    // Ask Kora to retry when its webhook arrives before the charge query has caught up.
    if (event.event === "charge.success" && payment.status !== "paid") {
      throw new CheckoutError(503, "Payment confirmation is still pending.");
    }
    return checkoutResponse({ accepted: true });
  } catch (error) {
    if (error instanceof CheckoutError && error.status === 404) return checkoutResponse({ accepted: true });
    return checkoutFailure(error);
  }
}
