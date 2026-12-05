import { CheckoutError } from "./service";

export function checkoutResponse(data: object, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function checkoutFailure(error: unknown) {
  if (error instanceof CheckoutError) {
    return checkoutResponse({ message: error.message, reference: error.reference }, error.status);
  }
  return checkoutResponse({ message: "Payment service is temporarily unavailable. Try again shortly." }, 503);
}

export async function checkoutJson(request: Request): Promise<Record<string, unknown>> {
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
    throw new CheckoutError(415, "Expected a JSON request.");
  }
  const reader = request.body?.getReader();
  if (!reader) throw new CheckoutError(400, "Request body is missing.");
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let text = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 8192) {
        await reader.cancel();
        throw new CheckoutError(413, "Request body is too large.");
      }
      text += decoder.decode(value, { stream: true });
    }
    const result: unknown = JSON.parse(text + decoder.decode());
    if (!result || typeof result !== "object" || Array.isArray(result)) throw new Error();
    return result as Record<string, unknown>;
  } catch (error) {
    if (error instanceof CheckoutError) throw error;
    throw new CheckoutError(400, "Request body is invalid.");
  }
}

export function acceptSiteRequest(request: Request, origin: string) {
  if (request.headers.get("origin") !== origin) {
    throw new CheckoutError(403, "Open checkout on the Arcetrix website and try again.");
  }
}

const rates = new Map<string, { expires: number; count: number }>();

export function limitPaymentRequests(request: Request, action: "initialize" | "verify") {
  const ip = request.headers.get("x-vercel-forwarded-for")?.split(",")[0].trim()
    || request.headers.get("x-real-ip")?.trim()
    || "local";
  const now = Date.now();
  if (rates.size > 1000) {
    for (const [key, rate] of rates) if (now >= rate.expires) rates.delete(key);
    if (rates.size > 1000) rates.clear();
  }
  const key = `${action}:${ip.slice(0, 70)}`;
  const last = rates.get(key);
  if (!last || last.expires <= now) {
    rates.set(key, { expires: now + 60_000, count: 1 });
    return;
  }
  if (last.count >= (action === "initialize" ? 10 : 60)) {
    throw new CheckoutError(429, "Too many payment requests. Wait a minute and try again.");
  }
  last.count++;
}
