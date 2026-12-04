// Vendor (tenant) subscriptions paid through Korapay — see
// docs/superpowers/specs/RESUME-erm-korapay-billing.md for the agreed rules.

const test = require('node:test');
const assert = require('node:assert');

const billing = require('../services/ermKorapayBilling.service');
const { resolveEntitlements } = require('../services/entitlements.service');

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-12-01T10:00:00.000Z');

function tenantDoc(extra = {}) {
  return {
    _id: 't1', name: 'Acme', contactEmail: 'owner@acme.ng', plan: 'free_trial',
    subscriptionStatus: 'trialing', addOns: [], billingRevision: 0, ...extra,
  };
}

// ── quote ─────────────────────────────────────────────────────────────────

test('quote multiplies the plan and add-on monthly prices by the months chosen', () => {
  const q = billing.quoteRenewal(tenantDoc(), { planKey: 'pro', months: 3, addOns: { extra_shop: 2, extra_warehouse: 1 } }, NOW);
  // pro 65,000 + 2 × 12,000 + 1 × 20,000 = 109,000 / month
  assert.strictEqual(q.monthlyTotal, 109000);
  assert.strictEqual(q.amount, 327000);
  assert.deepStrictEqual(q.addOns, [{ type: 'extra_shop', quantity: 2 }, { type: 'extra_warehouse', quantity: 1 }]);
  assert.strictEqual(q.appliesAs, 'restart');
  assert.strictEqual(q.startsAt.toISOString(), NOW.toISOString());
  assert.strictEqual(q.endsAt.toISOString(), '2027-03-01T10:00:00.000Z');
});

test('quote only accepts 1, 3, 6 or 12 months', () => {
  for (const months of [0, 2, 24, '3x', undefined]) {
    assert.throws(() => billing.quoteRenewal(tenantDoc(), { planKey: 'starter', months }, NOW), /1, 3, 6 or 12/);
  }
  assert.strictEqual(billing.quoteRenewal(tenantDoc(), { planKey: 'starter', months: '12' }, NOW).amount, 180000);
});

test('quote refuses unsold plans and add-ons on plans that cannot buy them', () => {
  for (const planKey of ['free_trial', 'custom', 'nope']) {
    assert.throws(() => billing.quoteRenewal(tenantDoc(), { planKey, months: 1 }, NOW), /plan/i);
  }
  assert.throws(
    () => billing.quoteRenewal(tenantDoc(), { planKey: 'starter', months: 1, addOns: { extra_shop: 1 } }, NOW),
    /add-ons/i,
  );
  assert.throws(
    () => billing.quoteRenewal(tenantDoc(), { planKey: 'pro', months: 1, addOns: { extra_shop: -1 } }, NOW),
    /quantity/i,
  );
});

test('renewing the same plan and add-ons while paid extends from the current end date', () => {
  const end = new Date(NOW.getTime() + 10 * DAY);
  const tenant = tenantDoc({
    plan: 'pro', subscriptionStatus: 'active', billingProvider: 'korapay', currentPeriodEnd: end,
    addOns: [{ type: 'extra_shop', quantity: 1 }],
  });
  const q = billing.quoteRenewal(tenant, { planKey: 'pro', months: 1, addOns: { extra_shop: 1 } }, NOW);
  assert.strictEqual(q.appliesAs, 'extend');
  assert.strictEqual(q.startsAt.toISOString(), end.toISOString());
});

test('changing plan or add-ons starts a new period now (no proration)', () => {
  const end = new Date(NOW.getTime() + 10 * DAY);
  const tenant = tenantDoc({ plan: 'pro', subscriptionStatus: 'active', billingProvider: 'korapay', currentPeriodEnd: end });
  assert.strictEqual(billing.quoteRenewal(tenant, { planKey: 'enterprise', months: 1 }, NOW).appliesAs, 'restart');
  assert.strictEqual(billing.quoteRenewal(tenant, { planKey: 'pro', months: 1, addOns: { extra_warehouse: 1 } }, NOW).appliesAs, 'restart');
});

test('an expired paid period restarts from now even on the same plan', () => {
  const tenant = tenantDoc({ plan: 'pro', subscriptionStatus: 'active', billingProvider: 'korapay', currentPeriodEnd: new Date(NOW.getTime() - DAY) });
  const q = billing.quoteRenewal(tenant, { planKey: 'pro', months: 1 }, NOW);
  assert.strictEqual(q.appliesAs, 'restart');
  assert.strictEqual(q.startsAt.toISOString(), NOW.toISOString());
});

test('month arithmetic clamps to the end of shorter months', () => {
  assert.strictEqual(billing.addMonths(new Date('2027-01-31T00:00:00Z'), 1).toISOString(), '2027-02-28T00:00:00.000Z');
});

// ── start checkout ────────────────────────────────────────────────────────

function fakeStore() {
  const payments = [];
  const ErmPayment = {
    rows: payments,
    async create(doc) { const row = { _id: `p${payments.length + 1}`, status: 'pending', ...doc }; payments.push(row); return row; },
    async updateOne(q, u) { const row = payments.find((p) => p.reference === q.reference); if (row) Object.assign(row, u.$set); },
    async findOne(q) { return payments.find((p) => p.reference === q.reference) || null; },
    async findOneAndUpdate(q, u) {
      const row = payments.find((p) => p._id === q._id && p.status === q.status);
      if (!row) return null;
      Object.assign(row, u.$set);
      return row;
    },
  };
  return ErmPayment;
}

test('starting checkout records the payment server-side and sends Korapay only ≤5 metadata keys', async () => {
  const ErmPayment = fakeStore();
  const charges = [];
  const result = await billing.startRenewal(tenantDoc(), { planKey: 'growth', months: 6 }, {
    ErmPayment,
    payments: { createKorapayCharge: async (amount, email, metadata, options) => { charges.push({ amount, email, metadata, options }); return { authorizationUrl: 'https://kora/pay', reference: options.reference }; } },
    env: { ADMIN_URL: 'https://admin.drinksharbour.com' },
    payerEmail: 'staff@acme.ng',
    now: NOW,
  });

  assert.strictEqual(charges.length, 1);
  const [c] = charges;
  assert.strictEqual(c.amount, 210000);
  assert.strictEqual(c.email, 'owner@acme.ng');
  assert.ok(c.options.reference.startsWith('DHERM-'));
  assert.deepStrictEqual(c.metadata, { kind: 'erm_subscription', tenantId: 't1', reference: c.options.reference });
  assert.ok(Object.keys(c.metadata).length <= 4, 'service adds createdAt; Kora allows 5');
  assert.strictEqual(c.options.callbackUrl, `https://admin.drinksharbour.com/settings/billing?korapay=${c.options.reference}`);

  const row = ErmPayment.rows[0];
  assert.strictEqual(row.tenant, 't1');
  assert.strictEqual(row.planKey, 'growth');
  assert.strictEqual(row.months, 6);
  assert.strictEqual(row.amount, 210000);
  assert.strictEqual(row.authorizationUrl, 'https://kora/pay');
  assert.deepStrictEqual(result, { authorizationUrl: 'https://kora/pay', reference: c.options.reference, amount: 210000 });
});

test('a gateway refusal marks the payment failed and rethrows', async () => {
  const ErmPayment = fakeStore();
  await assert.rejects(billing.startRenewal(tenantDoc(), { planKey: 'starter', months: 1 }, {
    ErmPayment,
    payments: { createKorapayCharge: async () => { throw new Error('AA021 limit'); } },
    env: {}, now: NOW,
  }), /AA021/);
  assert.strictEqual(ErmPayment.rows[0].status, 'failed');
});

// ── settle ────────────────────────────────────────────────────────────────

function settleDeps({ payment, tenant, verify }) {
  const ErmPayment = fakeStore();
  ErmPayment.rows.push({ _id: 'p1', status: 'pending', tenant: 't1', ...payment });
  const state = { tenant: { ...tenant }, updates: [] };
  const Tenant = {
    async findById() { return { ...state.tenant }; },
    async updateOne(q, u) {
      if (q.billingRevision !== (state.tenant.billingRevision || 0)) return { matchedCount: 0 };
      state.updates.push(u);
      Object.assign(state.tenant, u.$set, { billingRevision: (state.tenant.billingRevision || 0) + 1 });
      for (const k of Object.keys(u.$unset || {})) delete state.tenant[k];
      return { matchedCount: 1 };
    },
  };
  return { state, ErmPayment, deps: { ErmPayment, Tenant, payments: { verifyKorapayCharge: verify }, now: NOW } };
}

const paidCharge = (amount) => async (ref) => ({ success: true, status: 'paid', data: { reference: ref, amount, currency: 'NGN' } });

test('a verified payment activates the plan, sets the period and add-ons, and clears the trial', async () => {
  const { state, ErmPayment, deps } = settleDeps({
    payment: { reference: 'DHERM-1', planKey: 'pro', months: 3, amount: 219000, addOns: [{ type: 'extra_shop', quantity: 1 }] },
    tenant: tenantDoc({ trialEndsAt: new Date(NOW.getTime() + DAY) }),
    verify: paidCharge(219000),
  });
  const result = await billing.settleRenewal('DHERM-1', deps);

  assert.strictEqual(result.status, 'paid');
  assert.strictEqual(state.tenant.plan, 'pro');
  assert.strictEqual(state.tenant.subscriptionStatus, 'active');
  assert.strictEqual(state.tenant.billingProvider, 'korapay');
  assert.strictEqual(state.tenant.currentPeriodStart.toISOString(), NOW.toISOString());
  assert.strictEqual(state.tenant.currentPeriodEnd.toISOString(), '2027-03-01T10:00:00.000Z');
  assert.deepStrictEqual(state.tenant.addOns, [{ type: 'extra_shop', quantity: 1 }]);
  assert.ok(!('trialEndsAt' in state.tenant));
  assert.strictEqual(ErmPayment.rows[0].status, 'paid');
  assert.strictEqual(ErmPayment.rows[0].appliedAs, 'restart');
});

test('settling the same payment twice (webhook + return page) applies it once', async () => {
  const { state, deps } = settleDeps({
    payment: { reference: 'DHERM-1', planKey: 'starter', months: 1, amount: 15000, addOns: [] },
    tenant: tenantDoc(),
    verify: paidCharge(15000),
  });
  await billing.settleRenewal('DHERM-1', deps);
  const again = await billing.settleRenewal('DHERM-1', deps);
  assert.strictEqual(again.status, 'paid');
  assert.strictEqual(again.alreadyApplied, true);
  assert.strictEqual(state.updates.length, 1);
});

test('a same-plan renewal settles onto the end of the current paid period', async () => {
  const end = new Date(NOW.getTime() + 5 * DAY);
  const { state } = await (async () => {
    const ctx = settleDeps({
      payment: { reference: 'DHERM-1', planKey: 'starter', months: 1, amount: 15000, addOns: [] },
      tenant: tenantDoc({ plan: 'starter', subscriptionStatus: 'active', billingProvider: 'korapay', currentPeriodEnd: end, currentPeriodStart: new Date('2026-11-06T10:00:00Z') }),
      verify: paidCharge(15000),
    });
    await billing.settleRenewal('DHERM-1', ctx.deps);
    return ctx;
  })();
  assert.strictEqual(state.tenant.currentPeriodEnd.toISOString(), billing.addMonths(end, 1).toISOString());
  assert.strictEqual(state.tenant.currentPeriodStart.toISOString(), '2026-11-06T10:00:00.000Z', 'an extension keeps the period start');
});

test('an underpaid or non-NGN charge is not applied', async () => {
  for (const verify of [paidCharge(14000), async (ref) => ({ success: true, data: { reference: ref, amount: 15000, currency: 'USD' } })]) {
    const { state, ErmPayment, deps } = settleDeps({
      payment: { reference: 'DHERM-1', planKey: 'starter', months: 1, amount: 15000, addOns: [] },
      tenant: tenantDoc(),
      verify,
    });
    const result = await billing.settleRenewal('DHERM-1', deps);
    assert.strictEqual(result.status, 'needs_review');
    assert.strictEqual(state.updates.length, 0);
    assert.strictEqual(ErmPayment.rows[0].status, 'needs_review');
  }
});

test('an unpaid charge leaves the payment pending; an unknown reference reports unknown', async () => {
  const { state, deps } = settleDeps({
    payment: { reference: 'DHERM-1', planKey: 'starter', months: 1, amount: 15000, addOns: [] },
    tenant: tenantDoc(),
    verify: async (ref) => ({ success: false, status: 'failed', gatewayStatus: 'processing', reference: ref }),
  });
  assert.strictEqual((await billing.settleRenewal('DHERM-1', deps)).status, 'pending');
  assert.strictEqual(state.updates.length, 0);
  assert.strictEqual((await billing.settleRenewal('DHERM-nope', deps)).status, 'unknown');
});

test('a concurrent billing write is retried against the fresh tenant', async () => {
  const ctx = settleDeps({
    payment: { reference: 'DHERM-1', planKey: 'starter', months: 1, amount: 15000, addOns: [] },
    tenant: tenantDoc(),
    verify: paidCharge(15000),
  });
  const realUpdate = ctx.deps.Tenant.updateOne;
  let first = true;
  ctx.deps.Tenant.updateOne = async (q, u) => {
    if (first) { first = false; ctx.state.tenant.billingRevision = 7; return { matchedCount: 0 }; }
    return realUpdate(q, u);
  };
  assert.strictEqual((await billing.settleRenewal('DHERM-1', ctx.deps)).status, 'paid');
  assert.strictEqual(ctx.state.updates.length, 1);
});

// ── expiry ────────────────────────────────────────────────────────────────

test('a Korapay tenant keeps full access for 3 days after the period ends, then goes read-only', () => {
  const end = new Date('2026-12-01T00:00:00Z');
  const tenant = { status: 'approved', plan: 'pro', subscriptionStatus: 'active', billingProvider: 'korapay', currentPeriodEnd: end };
  assert.strictEqual(resolveEntitlements(tenant, new Date(end.getTime() + 2.9 * DAY)).writesAllowed, true);
  const lapsed = resolveEntitlements(tenant, new Date(end.getTime() + 3.1 * DAY));
  assert.strictEqual(lapsed.writesAllowed, false);
  assert.strictEqual(lapsed.reason, 'subscription_past_due');
  assert.ok(lapsed.capabilities.length > 0, 'read-only keeps the plan capabilities');
});

test('Paystack-managed tenants are not degraded by a past period end (Paystack webhooks own that)', () => {
  const tenant = { status: 'approved', plan: 'pro', subscriptionStatus: 'active', currentPeriodEnd: new Date('2026-01-01') };
  assert.strictEqual(resolveEntitlements(tenant, NOW).writesAllowed, true);
});
