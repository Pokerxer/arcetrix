'use strict';
// Pickup customer emails — pure checks (no DB, no mail). C4-03 / C4-06.
const test = require('node:test');
const assert = require('node:assert/strict');

process.env.NODE_ENV = process.env.NODE_ENV || 'test';
const { buildPickupEmail, KINDS } = require('../services/pickup/pickupEmails');
const notifications = require('../services/pickup/notifications');

const ctx = {
  reservationId: '65f000000000000000000001', number: 'DH-PU-00042', firstName: 'Funmi',
  tenantName: 'Harbourline Wines', branchName: 'Wuse 2',
  address: { line1: '12 Aminu Kano Cres', city: 'Abuja', state: 'FCT', landmark: 'Banex' },
  pickupWindow: { start: new Date('2026-12-15T10:00:00Z'), end: new Date('2026-12-15T12:00:00Z') },
  totalMinor: 2500000, declineReason: 'out_of_stock', declineNote: null, saleNumber: 'DH-PU-00042-S', paymentReference: 'dhp-abc',
};

test('event → email map: only the five customer-facing transitions mail', () => {
  const k = notifications.kindFor;
  assert.equal(k({ action: 'confirm', to: 'confirmed_held' }), 'confirmed');
  assert.equal(k({ action: 'decline', to: 'declined' }), 'declined');
  assert.equal(k({ action: 'expire', to: 'expired_unpaid' }), 'expired');
  assert.equal(k({ action: 'expire', from: 'paid', to: 'paid_uncollected' }), null, 'paid → uncollected is not an expiry mail');
  assert.equal(k({ action: 'payment_verified', to: 'paid' }), 'paid');
  assert.equal(k({ action: 'payment_unfulfillable', to: 'refund_pending' }), 'refund_pending');
  for (const a of ['create', 'scan', 'code_issue', 'cancel', 'handover', 'collected', 'link_issue', 'link_supersede', 'payment_mismatch', 'revise_propose']) {
    assert.equal(k({ action: a }), null, a);
  }
  assert.equal(k(null), null);
});

test('every template: first name only, link to my-account/pickup, never a code or QR', () => {
  for (const kind of KINDS) {
    const { subject, html, text } = buildPickupEmail(kind, { ...ctx, firstName: 'Funmi' });
    assert.ok(subject.includes('DH-PU-00042'), `${kind} subject`);
    assert.match(html, /Hello <strong>Funmi<\/strong>/, kind);
    assert.match(text, /^Hello Funmi,/, kind);
    assert.ok(html.includes('/my-account/pickup/65f000000000000000000001'), `${kind} link`);
    for (const body of [html, text]) {
      assert.doesNotMatch(body, /dhr1\./, `${kind} must not carry a QR payload`);
      assert.doesNotMatch(body, /\b[A-Z0-9]{4}-[A-Z0-9]{4}\b/, `${kind} must not carry a backup code`);
      assert.doesNotMatch(body, /<svg/i, `${kind} must not carry a QR image`);
    }
  }
});

test('confirmed carries window, branch address and total; says the code is in the account', () => {
  const { html, text } = buildPickupEmail('confirmed', ctx);
  assert.ok(html.includes('12 Aminu Kano Cres') && html.includes('near Banex') && html.includes('Abuja'));
  assert.ok(html.includes('Harbourline Wines — Wuse 2'));
  assert.ok(text.includes('Pickup window:') && !text.includes('Pickup window: —'));
  assert.ok(text.includes('₦25,000.00'));
  assert.match(text, /never send the code by email/);
});

test('declined carries the cashier reason and note, HTML-escaped', () => {
  const { html, text } = buildPickupEmail('declined', { ...ctx, declineReason: 'other', declineNote: 'Fridge <b>broke</b> & "warm"' });
  assert.ok(html.includes('Fridge &lt;b&gt;broke&lt;/b&gt; &amp; &quot;warm&quot;'));
  assert.ok(!html.includes('<b>broke</b>'));
  assert.ok(text.includes('Note from the branch: Fridge <b>broke</b>'));
  assert.ok(buildPickupEmail('declined', ctx).text.includes('out of stock'));
});

test('paid receipt: reservation number, receipt number, reference, branch, total', () => {
  const { text } = buildPickupEmail('paid', ctx);
  for (const s of ['DH-PU-00042', 'Receipt number: DH-PU-00042-S', 'dhp-abc', 'Harbourline Wines — Wuse 2', 'Total paid: ₦25,000.00']) assert.ok(text.includes(s), s);
});

test('greeting falls back to "there" and escapes a hostile first name', () => {
  assert.match(buildPickupEmail('expired', { ...ctx, firstName: '' }).html, /Hello <strong>there<\/strong>/);
  assert.ok(buildPickupEmail('expired', { ...ctx, firstName: '<img>' }).html.includes('&lt;img&gt;'));
});

test('schedule never throws and is inert in NODE_ENV=test without an injected sender', async () => {
  assert.equal(process.env.NODE_ENV, 'test');
  notifications.setSender(null);
  assert.doesNotThrow(() => notifications.schedule({ _id: 'x', action: 'confirm', to: 'confirmed_held' }, null));
  assert.doesNotThrow(() => notifications.schedule(undefined, undefined));
  assert.doesNotThrow(() => notifications.schedule({ action: 'confirm' }, { once() { throw new Error('boom'); } }));
  assert.equal(await notifications.deliver('anything'), 'disabled');
  await notifications.flush();
});
