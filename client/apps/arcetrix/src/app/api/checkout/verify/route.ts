import { checkoutServices } from "@/lib/checkout/config";
import { checkoutFailure, checkoutResponse, limitPaymentRequests } from "@/lib/checkout/http";
import { CheckoutError, isArcetrixReference, reconcile } from "@/lib/checkout/service";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const reference = new URL(request.url).searchParams.get("reference");
    if (!isArcetrixReference(reference)) throw new CheckoutError(400, "Enter a valid Arcetrix payment reference.");
    limitPaymentRequests(request, "verify");
    const { store, provider } = checkoutServices();
    return checkoutResponse(await reconcile(store, provider, reference));
  } catch (error) {
    return checkoutFailure(error);
  }
}
