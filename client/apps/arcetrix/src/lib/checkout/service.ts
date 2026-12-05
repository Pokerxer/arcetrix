export type PaymentStatus = "pending" | "paid" | "failed";

export type CheckoutDraft = {
  reference: string;
  packageId: string;
  packageName: string;
  buildPriceNgn: number;
  depositNgn: number;
  monthlyNgn: number;
  name: string;
  email: string;
  business: string;
  agreementVersion: string;
};

export type Payment = Omit<CheckoutDraft, "reference"> & {
  _id: string;
  status: PaymentStatus;
  createdAt: Date;
  initializationRetryAt: Date;
  paidAt?: Date;
  checkoutUrl?: string;
};

export interface PaymentStore {
  create(record: Payment): Promise<boolean>;
  find(reference: string): Promise<Payment | null>;
  claimRetry(reference: string, now: Date, retryAt: Date): Promise<boolean>;
  saveCheckoutUrl(reference: string, checkoutUrl: string): Promise<void>;
  updateStatus(reference: string, status: Exclude<PaymentStatus, "pending">): Promise<Payment | null>;
}

export type ProviderCharge = {
  reference?: unknown;
  amount?: unknown;
  amount_paid?: unknown;
  currency?: unknown;
  status?: unknown;
};

export interface PaymentProvider {
  initialize(payment: Payment): Promise<string>;
  verify(reference: string): Promise<ProviderCharge | null>;
}

export class CheckoutError extends Error {
  readonly status: number;
  readonly reference?: string;

  constructor(status: number, message: string, reference?: string) {
    super(message);
    this.status = status;
    this.reference = reference;
  }
}

export const attemptIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const referencePrefix = "arc-web-";
export const isArcetrixReference = (reference: unknown): reference is string =>
  typeof reference === "string" && reference.startsWith(referencePrefix) &&
  attemptIdPattern.test(reference.slice(referencePrefix.length));

export async function checkout(store: PaymentStore, provider: PaymentProvider, draft: CheckoutDraft) {
  const { reference, ...details } = draft;
  const now = new Date();
  const initializationRetryAt = new Date(now.getTime() + 30_000);
  const payment: Payment = { ...details, _id: reference, status: "pending", createdAt: now, initializationRetryAt };

  if (!(await store.create(payment))) {
    const existing = await store.find(reference);
    if (!existing || existing.packageId !== draft.packageId || existing.email !== draft.email ||
      existing.name !== draft.name || existing.business !== draft.business ||
      existing.depositNgn !== draft.depositNgn || existing.buildPriceNgn !== draft.buildPriceNgn ||
      existing.monthlyNgn !== draft.monthlyNgn || existing.agreementVersion !== draft.agreementVersion) {
      throw new CheckoutError(409, "These details differ from your earlier attempt. Check the earlier payment before trying again.", reference);
    }
    if (existing.status === "pending" && existing.checkoutUrl) return { checkoutUrl: existing.checkoutUrl, reference };
    if (existing.status !== "pending" || existing.initializationRetryAt > now) {
      throw new CheckoutError(409, "Check the status of this payment before trying again.", reference);
    }
    let charge: ProviderCharge | null;
    try {
      charge = await provider.verify(reference);
    } catch {
      throw new CheckoutError(503, "Kora could not check this payment yet. Try again shortly.", reference);
    }
    if (charge || !(await store.claimRetry(reference, now, initializationRetryAt))) {
      throw new CheckoutError(409, "Check the status of this payment before trying again.", reference);
    }
  }

  try {
    const checkoutUrl = await provider.initialize(payment);
    await store.saveCheckoutUrl(reference, checkoutUrl);
    return { checkoutUrl, reference };
  } catch {
    throw new CheckoutError(503, "We could not connect you to Kora. Check the payment status before trying again.", reference);
  }
}

function matchesAmount(value: unknown, naira: number) {
  const raw = typeof value === "number" || typeof value === "string" ? String(value) : "";
  return /^\d{1,12}(\.\d{1,2})?$/.test(raw) && Math.round(Number(raw) * 100) === naira * 100;
}

function receipt(payment: Payment) {
  return {
    reference: payment._id,
    packageName: payment.packageName,
    depositNgn: payment.depositNgn,
    buildBalanceNgn: payment.buildPriceNgn - payment.depositNgn,
    currency: "NGN",
    status: payment.status,
    paidAt: payment.paidAt?.toISOString() ?? null,
  };
}

export async function reconcile(store: PaymentStore, provider: PaymentProvider, reference: string) {
  const payment = await store.find(reference);
  if (!payment) throw new CheckoutError(404, "We could not find this website payment.");
  if (payment.status === "paid") return receipt(payment);

  const charge = await provider.verify(reference);
  if (!charge) return receipt(payment);
  if (charge.reference !== payment._id || charge.currency !== "NGN" || !matchesAmount(charge.amount, payment.depositNgn)) {
    throw new CheckoutError(409, "We could not match the payment to your project. Contact Arcetrix with your reference.");
  }

  if (charge.status === "success") {
    if (!matchesAmount(charge.amount_paid, payment.depositNgn)) {
      throw new CheckoutError(409, "The amount received needs review. Contact Arcetrix with your reference.");
    }
    const updated = await store.updateStatus(reference, "paid");
    if (updated) return receipt(updated);
    throw new CheckoutError(503, "We could not save the payment confirmation. Check again shortly.");
  }
  if (charge.status === "failed" || charge.status === "expired") {
    const updated = await store.updateStatus(reference, "failed");
    if (updated) return receipt(updated);
  }

  return receipt(payment);
}
