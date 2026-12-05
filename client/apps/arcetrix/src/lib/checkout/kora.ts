import { createHmac, timingSafeEqual } from "node:crypto";
import type { Payment, PaymentProvider, ProviderCharge } from "./service.ts";

const API = "https://api.korapay.com/merchant/api/v1/charges";

type GatewayResult = { status?: boolean; data?: ProviderCharge & { checkout_url?: unknown } };
type KoraConfig = { secret: string; origin: string };

export function validWebhookSignature(data: unknown, signature: string | null, secret: string) {
  if (!data || typeof data !== "object" || Array.isArray(data) || !signature || !/^[\da-f]{64}$/i.test(signature)) {
    return false;
  }
  const expected = createHmac("sha256", secret).update(JSON.stringify(data)).digest();
  return timingSafeEqual(expected, Buffer.from(signature, "hex"));
}

export function koraProvider(config: KoraConfig, fetcher = fetch): PaymentProvider {
  const request = (url: string, data?: object) => fetcher(url, {
    method: data ? "POST" : "GET",
    headers: {
      Authorization: `Bearer ${config.secret}`,
      Accept: "application/json",
      ...(data ? { "Content-Type": "application/json" } : {}),
    },
    body: data ? JSON.stringify(data) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(12_000),
    redirect: "error",
  });

  return {
    async initialize(payment: Payment) {
      const response = await request(`${API}/initialize`, {
        reference: payment._id,
        amount: payment.depositNgn,
        currency: "NGN",
        customer: { name: payment.name, email: payment.email },
        redirect_url: `${config.origin}/checkout/return/`,
        notification_url: `${config.origin}/api/checkout/webhook/`,
        merchant_bears_cost: true,
        narration: `Arcetrix ${payment.packageName} deposit`,
      });
      if (!response.ok) throw new Error("Kora failed to initialize a payment");
      const result: GatewayResult = await response.json();
      if (result.status !== true || result.data?.reference !== payment._id || typeof result.data.checkout_url !== "string") {
        throw new Error("Kora returned an incomplete initialization result");
      }
      const url = new URL(result.data.checkout_url);
      if (url.origin !== "https://checkout.korapay.com" || url.username || url.password) {
        throw new Error("Kora returned an invalid checkout origin");
      }
      return url.href;
    },
    async verify(reference) {
      const response = await request(`${API}/${encodeURIComponent(reference)}`);
      if (response.status === 404) return null;
      if (!response.ok) throw new Error("Kora verification is unavailable");
      const result: GatewayResult = await response.json();
      if (result.status !== true || !result.data) throw new Error("Kora returned an incomplete verification result");
      return result.data;
    },
  };
}
