import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { CheckoutError, checkout, reconcile } from "../src/lib/checkout/service.ts";
import { validWebhookSignature } from "../src/lib/checkout/kora.ts";

const reference = "arc-web-550e8400-e29b-41d4-a716-446655440000";
const draft = { reference, packageId: "launch", packageName: "Launch", buildPriceNgn: 400000,
  depositNgn: 200000, monthlyNgn: 40000, name: "Example Client", email: "client@example.com",
  business: "Example Company", agreementVersion: "2026-12-04" };

function fixture() {
  const records = new Map();
  let calls = 0;
  let charge = { status: "success", reference, currency: "NGN", amount: "200000.00", amount_paid: "200000.00" };
  return {
    calls: () => calls,
    setCharge: (value) => { charge = value; },
    store: {
      find: async (ref) => records.get(ref) ?? null,
      create: async (record) => {
        if (records.has(record._id)) return false;
        records.set(record._id, record);
        return true;
      },
      claimRetry: async (ref, now, retryAt) => {
        const record = records.get(ref);
        if (record.status !== "pending" || record.checkoutUrl || record.initializationRetryAt > now) return false;
        record.initializationRetryAt = retryAt;
        return true;
      },
      saveCheckoutUrl: async (ref, url) => { records.get(ref).checkoutUrl = url; },
      updateStatus: async (ref, status) => {
        const record = records.get(ref);
        if (record.status !== "paid") record.status = status;
        return record;
      },
    },
    provider: {
      initialize: async () => {
        calls++;
        return "https://checkout.korapay.com/payment";
      },
      verify: async () => charge,
    },
  };
}

test("concurrent retries initialize one payment and preserve the exact agreed amount", async () => {
  const { store, provider, calls } = fixture();
  const results = await Promise.allSettled([checkout(store, provider, draft), checkout(store, provider, draft)]);
  assert.ok(results.some((result) => result.status === "fulfilled"));
  assert.equal(calls(), 1);
  const record = await store.find(reference);
  assert.equal(record.depositNgn, 200000);
  assert.equal(record.agreementVersion, draft.agreementVersion);
  assert.deepEqual(await checkout(store, provider, draft), {
    checkoutUrl: "https://checkout.korapay.com/payment",
    reference,
  });
  await assert.rejects(checkout(store, provider, { ...draft, packageId: "other" }), CheckoutError);
});

test("confirm only matching payments and exclude customer details from receipts", async () => {
  const { store, provider, setCharge } = fixture();
  await checkout(store, provider, draft);
  for (const overrides of [{ currency: "USD" }, { amount: "1" }, { amount_paid: "1" }, { reference: "different" }]) {
    setCharge({ status: "success", reference, currency: "NGN", amount: 200000, amount_paid: 200000, ...overrides });
    await assert.rejects(reconcile(store, provider, reference), CheckoutError);
    assert.equal((await store.find(reference)).status, "pending");
  }
  setCharge({ status: "success", reference, currency: "NGN", amount: 200000, amount_paid: 200000 });
  const receipt = await reconcile(store, provider, reference);
  assert.equal(receipt.status, "paid");
  assert.equal(receipt.depositNgn, 200000);
  assert.equal(receipt.email, undefined);
  assert.equal(receipt.checkoutUrl, undefined);
});

test("pending and failed responses cannot reverse a verified payment", async () => {
  const { store, provider, setCharge } = fixture();
  await checkout(store, provider, draft);
  const verification = { reference, currency: "NGN", amount: 200000, amount_paid: 200000 };
  setCharge({ ...verification, status: "processing" });
  assert.equal((await reconcile(store, provider, reference)).status, "pending");
  setCharge({ ...verification, status: "failed" });
  assert.equal((await reconcile(store, provider, reference)).status, "failed");
  setCharge({ ...verification, status: "success" });
  assert.equal((await reconcile(store, provider, reference)).status, "paid");
  setCharge({ ...verification, status: "failed" });
  assert.equal((await reconcile(store, provider, reference)).status, "paid");
});

test("an uncertain provider response never creates a second charge for the same attempt", async () => {
  const { store, provider, calls } = fixture();
  const initialize = provider.initialize;
  provider.initialize = async () => {
    await initialize();
    throw new Error("connection closed");
  };
  await assert.rejects(checkout(store, provider, draft), CheckoutError);
  await assert.rejects(checkout(store, provider, draft), CheckoutError);
  assert.equal(calls(), 1);
  assert.equal((await reconcile(store, provider, reference)).status, "paid");
});

test("an attempt can resume with the same reference after Kora confirms it was never created", async () => {
  const { store, provider, calls, setCharge } = fixture();
  const initialize = provider.initialize;
  provider.initialize = async () => {
    await initialize();
    throw new Error("offline before charge initialization");
  };
  await assert.rejects(checkout(store, provider, draft), CheckoutError);
  (await store.find(reference)).initializationRetryAt = new Date(0);
  setCharge(null);
  provider.initialize = initialize;
  const results = await Promise.allSettled([checkout(store, provider, draft), checkout(store, provider, draft)]);
  assert.ok(results.some((result) => result.status === "fulfilled"));
  assert.equal(calls(), 2);
  assert.equal((await store.find(reference))._id, reference);
});

test("webhooks require the Kora signature over event data", () => {
  const data = { reference, status: "success", currency: "NGN", amount: 200000 };
  const secret = "test-webhook-secret";
  const signature = createHmac("sha256", secret).update(JSON.stringify(data)).digest("hex");
  assert.equal(validWebhookSignature(data, signature, secret), true);
  assert.equal(validWebhookSignature({ ...data, amount: 20 }, signature, secret), false);
  assert.equal(validWebhookSignature(data, "malformed", secret), false);
});
