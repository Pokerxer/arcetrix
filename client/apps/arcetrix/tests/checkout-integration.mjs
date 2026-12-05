import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);

test("built checkout handlers price, initialize and verify a website deposit", async (t) => {
  const origin = "https://arcetrix.example";
  const secret = "test-only-kora-key";
  const { MongoClient, MongoServerError } = require("mongodb");
  const records = new Map();
  const collection = {
    async insertOne(record) {
      if (records.has(record._id)) throw new MongoServerError({ code: 11000 });
      records.set(record._id, { ...record });
    },
    async findOne({ _id }) {
      return records.get(_id) ?? null;
    },
    async updateOne({ _id, status }, { $set }) {
      const record = records.get(_id);
      if (!record || record.status !== status) return { modifiedCount: 0 };
      Object.assign(record, $set);
      return { modifiedCount: 1 };
    },
    async findOneAndUpdate({ _id }, { $set, $unset }) {
      const record = records.get(_id);
      if (!record || record.status === "paid") return null;
      Object.assign(record, $set);
      for (const key of Object.keys($unset)) delete record[key];
      return record;
    },
  };

  t.mock.method(MongoClient.prototype, "connect", async function () { return this; });
  t.mock.method(MongoClient.prototype, "db", () => ({ collection: () => collection }));

  const uuid = "550e8400-e29b-41d4-a716-446655440000";
  const reference = `arc-web-${uuid}`;
  let charges = 0;
  let verifiedAmount = 1;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.ok(String(url).startsWith("https://api.korapay.com/merchant/api/v1/charges/"));
    assert.equal(options.headers.Authorization, `Bearer ${secret}`);
    if (String(url).endsWith("/initialize")) {
      charges++;
      const request = JSON.parse(options.body);
      assert.equal(request.amount, 225000);
      assert.equal(request.reference, reference);
      assert.equal(request.redirect_url, `${origin}/checkout/return/`);
      assert.equal(request.notification_url, `${origin}/api/checkout/webhook/`);
      return Response.json({ status: true, data: { reference, checkout_url: "https://checkout.korapay.com/test-payload" } });
    }
    return Response.json({
      status: true,
      data: { reference, amount: verifiedAmount, amount_paid: verifiedAmount, status: "success", currency: "NGN" },
    });
  });

  const handlers = (route) => require(`../.next/server/app/api/checkout/${route}/route.js`).routeModule.userland;
  const initialize = handlers("initialize").POST;
  const verify = handlers("verify").GET;
  const webhook = handlers("webhook").POST;
  const payload = {
    packageId: "brand-site", attemptId: uuid, name: "Example Customer", business: "Example Retail",
    email: "example@example.com", agreementVersion: "2026-12-04",
    buildPriceNgn: 450000, depositNgn: 225000, monthlyNgn: 45000,
  };
  const start = (body = payload, requestOrigin = origin) => new Request(`${origin}/api/checkout/initialize/`, {
    method: "POST",
    headers: { "Content-Type": "application/json", origin: requestOrigin },
    body: JSON.stringify(body),
  });
  const verification = () => new Request(`${origin}/api/checkout/verify/?reference=${reference}`);

  process.env.ARCETRIX_CHECKOUT_ENABLED = "false";
  assert.equal((await initialize(start())).status, 503);
  process.env.ARCETRIX_CHECKOUT_ENABLED = "true";
  process.env.ARCETRIX_SITE_URL = origin;
  process.env.ARCETRIX_KORA_SECRET_KEY = secret;
  process.env.ARCETRIX_MONGODB_URI = "mongodb://localhost/arcetrix_fixture";

  assert.equal((await initialize(start(payload, "https://elsewhere.example"))).status, 403);
  assert.equal((await initialize(start({ ...payload, agreementVersion: "" }))).status, 400);
  assert.equal((await initialize(start({ ...payload, depositNgn: 1 }))).status, 409);

  const initialized = await initialize(start());
  assert.equal(initialized.status, 200);
  assert.equal(initialized.headers.get("cache-control"), "no-store");
  assert.deepEqual(await initialized.json(), { reference, checkoutUrl: "https://checkout.korapay.com/test-payload" });
  assert.equal((await initialize(start())).status, 200);
  assert.equal(charges, 1);

  const data = { reference, status: "success", amount: 225000, currency: "NGN" };
  const signature = createHmac("sha256", secret).update(JSON.stringify(data)).digest("hex");
  const callback = (value) => new Request(`${origin}/api/checkout/webhook/`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-korapay-signature": value },
    body: JSON.stringify({ event: "charge.success", data }),
  });
  assert.equal((await webhook(callback("bad-signature"))).status, 401);
  assert.equal((await webhook(callback(signature))).status, 409);
  assert.equal(records.get(reference).status, "pending");

  verifiedAmount = 225000;
  assert.equal((await webhook(callback(signature))).status, 200);
  const verified = await verify(verification());
  assert.equal(verified.status, 200);
  assert.equal(verified.headers.get("cache-control"), "no-store");
  const receipt = await verified.json();
  assert.deepEqual(Object.keys(receipt).sort(), ["buildBalanceNgn", "currency", "depositNgn", "packageName", "paidAt", "reference", "status"]);
  assert.equal(receipt.status, "paid");
  assert.equal(receipt.depositNgn, 225000);
  assert.equal(receipt.buildBalanceNgn, 225000);
  process.env.ARCETRIX_CHECKOUT_ENABLED = "false";
  assert.equal((await initialize(start())).status, 503);
  assert.equal((await webhook(callback(signature))).status, 200);
  assert.equal((await (await verify(verification())).json()).paidAt, receipt.paidAt);
});
