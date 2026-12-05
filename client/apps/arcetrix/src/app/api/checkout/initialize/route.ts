import { WEBSITE_PLANS } from "@/content/website-pricing";
import { checkoutAvailable, checkoutServices } from "@/lib/checkout/config";
import { acceptSiteRequest, checkoutFailure, checkoutJson, checkoutResponse, limitPaymentRequests } from "@/lib/checkout/http";
import { attemptIdPattern, checkout, CheckoutError, referencePrefix } from "@/lib/checkout/service";
import { CHECKOUT_AGREEMENT_VERSION } from "@/lib/checkout/terms";

export const runtime = "nodejs";

const field = (value: unknown) => typeof value === "string" ? value.trim() : "";

export async function POST(request: Request) {
  try {
    if (!checkoutAvailable()) {
      throw new CheckoutError(503, "Online deposits are currently unavailable. Contact Arcetrix to arrange payment.");
    }
    const { origin, store, provider } = checkoutServices();
    acceptSiteRequest(request, origin);
    limitPaymentRequests(request, "initialize");

    const input = await checkoutJson(request);
    const plan = WEBSITE_PLANS.find((option) => option.id === input.packageId);
    const attemptId = field(input.attemptId);
    const name = field(input.name);
    const email = field(input.email).toLowerCase();
    const business = field(input.business);
    if (!plan || !attemptIdPattern.test(attemptId)) throw new CheckoutError(400, "Choose a website package and try again.");
    if (name.length < 2 || name.length > 100 || business.length < 2 || business.length > 100 ||
      email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new CheckoutError(400, "Enter your name, business name, and a valid email address.");
    }
    if (input.agreementVersion !== CHECKOUT_AGREEMENT_VERSION) {
      throw new CheckoutError(400, "Review and accept the current checkout terms before continuing.");
    }
    if (input.depositNgn !== plan.depositNgn || input.buildPriceNgn !== plan.buildPriceNgn || input.monthlyNgn !== plan.monthlyNgn) {
      throw new CheckoutError(409, "This package has changed. Reload the page to review the current price.");
    }

    return checkoutResponse(await checkout(store, provider, {
      reference: referencePrefix + attemptId,
      packageId: plan.id,
      packageName: plan.name,
      buildPriceNgn: plan.buildPriceNgn,
      depositNgn: plan.depositNgn,
      monthlyNgn: plan.monthlyNgn,
      name, email, business,
      agreementVersion: CHECKOUT_AGREEMENT_VERSION,
    }));
  } catch (error) {
    return checkoutFailure(error);
  }
}
