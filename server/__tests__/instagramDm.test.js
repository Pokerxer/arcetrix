'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const core = require('../services/instagramDm/core');

const BIZ = '17841413503075968';
const CUST = '9990001';

const sign = (buf, secret) => 'sha256=' + crypto.createHmac('sha256', secret).update(buf).digest('hex');

const webhook = (message, { sender = CUST, recipient = BIZ } = {}) => ({
  object: 'instagram',
  entry: [{ id: BIZ, time: 1, messaging: [{ sender: { id: sender }, recipient: { id: recipient }, timestamp: 1, message }] }],
});

function memoryStore() {
  const rows = [];
  return {
    rows,
    async insert(row) {
      if (rows.some((r) => r.mid === row.mid)) return false;
      rows.push({ ...row });
      return true;
    },
    async update(mid, patch) {
      const r = rows.find((x) => x.mid === mid);
      if (r) Object.assign(r, patch);
    },
    async recent(customerId, since, limit) {
      return rows.filter((r) => r.customerId === customerId && r.sentAt >= since)
        .slice().reverse().slice(0, limit);
    },
    async countBotSince(customerId, since) {
      return rows.filter((r) => r.customerId === customerId && r.author === 'bot' && r.sentAt >= since).length;
    },
    async findBotEcho(customerId, text, since) {
      return rows.find((r) => r.customerId === customerId && r.author === 'bot' && r.text === text && r.sentAt >= since) || null;
    },
  };
}

function deps(overrides = {}) {
  const sent = [];
  const chatCalls = [];
  let mid = 0;
  return {
    sent,
    chatCalls,
    store: memoryStore(),
    autoReply: true,
    now: () => new Date('2026-12-17T10:00:00Z'),
    chatbot: async (args) => {
      chatCalls.push(args);
      return { response: 'We have **Hennessy VS** in stock.', products: [{ name: 'Hennessy VS', slug: 'hennessy-vs', minPrice: 65000 }] };
    },
    send: async (to, text) => { sent.push({ to, text }); return { messageId: `out-${++mid}` }; },
    ...overrides,
  };
}

const msg = (mid, text, extra = {}) => ({ type: 'message', mid, customerId: CUST, text, hasAttachment: false, ...extra });

test('verifySignature accepts the exact bytes and rejects anything else', () => {
  const raw = Buffer.from('{"object":"instagram"}');
  assert.equal(core.verifySignature(raw, sign(raw, 's3'), 's3'), true);
  assert.equal(core.verifySignature(raw, sign(raw, 'other'), 's3'), false);
  assert.equal(core.verifySignature(Buffer.from('{"object": "instagram"}'), sign(raw, 's3'), 's3'), false);
  assert.equal(core.verifySignature(raw, sign(raw, 's3'), ''), false);
  assert.equal(core.verifySignature(undefined, sign(raw, 's3'), 's3'), false);
  assert.equal(core.verifySignature(raw, 'sha1=abc', 's3'), false);
});

test('parseWebhook separates customer messages from echoes and drops non-messages', () => {
  const inbound = core.parseWebhook(webhook({ mid: 'm1', text: '  hi  ' }), { businessId: BIZ });
  assert.deepEqual(inbound.map((e) => [e.type, e.customerId, e.text]), [['message', CUST, 'hi']]);

  const echo = core.parseWebhook(webhook({ mid: 'm2', text: 'hello', is_echo: true }, { sender: BIZ, recipient: CUST }), { businessId: BIZ });
  assert.deepEqual(echo.map((e) => [e.type, e.customerId]), [['echo', CUST]]);

  assert.deepEqual(core.parseWebhook({ object: 'instagram', entry: [{ messaging: [{ sender: { id: CUST }, recipient: { id: BIZ }, read: { mid: 'x' } }] }] }), []);
  assert.deepEqual(core.parseWebhook({ object: 'whatsapp_business_account', entry: [] }), []);
  assert.deepEqual(core.parseWebhook(webhook({ mid: 'm3', is_deleted: true })), []);
});

test('formatReply strips markdown, adds product links and stays within 1000 chars', () => {
  const out = core.formatReply({ response: '## Hi\nTry **this** [page](https://x.com/a)', products: [{ name: 'Ciroc', slug: 'ciroc', minPrice: 30000 }] });
  assert.ok(!out.includes('**') && !out.includes('##'));
  assert.ok(out.includes('page (https://x.com/a)'));
  assert.ok(out.includes('• Ciroc — from ₦30,000\nhttps://drinksharbour.com/product/ciroc'));

  const long = core.formatReply({ response: 'x'.repeat(5000), products: [{ name: 'A', slug: 'a', minPrice: 1 }] });
  assert.ok(long.length <= core.MAX_REPLY_CHARS);
  assert.ok(long.endsWith('/product/a'));

  assert.equal(core.formatReply(null), core.ERROR_REPLY);
});

test('a customer message gets the chatbot answer, recorded before sending', async () => {
  const d = deps();
  assert.equal(await core.handleEvent(msg('m1', 'do you have hennessy'), d), 'replied');
  assert.equal(d.sent.length, 1);
  assert.equal(d.sent[0].to, CUST);
  assert.ok(d.sent[0].text.includes('Hennessy VS') && d.sent[0].text.includes('/product/hennessy-vs'));
  assert.equal(d.store.rows.find((r) => r.mid === 'm1').status, 'replied');
  assert.ok(d.store.rows.find((r) => r.mid === 'out-1' && r.author === 'bot'));
});

test('a retried webhook (same mid) never replies twice', async () => {
  const d = deps();
  await core.handleEvent(msg('m1', 'hi there'), d);
  assert.equal(await core.handleEvent(msg('m1', 'hi there'), d), 'duplicate');
  assert.equal(d.sent.length, 1);
});

test('kill switch off: message stored, nothing sent, chatbot not called', async () => {
  const d = deps({ autoReply: false });
  assert.equal(await core.handleEvent(msg('m1', 'price of ciroc'), d), 'skipped:auto_reply_off');
  assert.equal(d.sent.length, 0);
  assert.equal(d.chatCalls.length, 0);
});

test('the echo of our own reply is not mistaken for a human', async () => {
  const d = deps();
  await core.handleEvent(msg('m1', 'hennessy?'), d);
  const echoText = d.sent[0].text;
  assert.equal(await core.handleEvent({ type: 'echo', mid: 'out-1', customerId: CUST, text: echoText }, d), 'echo_bot');
  assert.equal(await core.handleEvent(msg('m2', 'and ciroc?'), d), 'replied');
});

test('staff typing in the Instagram app pauses the bot for that customer', async () => {
  const d = deps();
  assert.equal(await core.handleEvent({ type: 'echo', mid: 'h1', customerId: CUST, text: 'Hi, this is Tunde' }, d), 'echo_human');
  assert.equal(await core.handleEvent(msg('m1', 'ok thanks'), d), 'skipped:human_active');
  assert.equal(d.sent.length, 0);
});

test('asking for a human hands over once, then the bot stays quiet', async () => {
  const d = deps();
  assert.equal(await core.handleEvent(msg('m1', 'can I speak to a real person'), d), 'handover');
  assert.equal(d.sent[0].text, core.HANDOVER_REPLY);
  assert.equal(d.chatCalls.length, 0);
  assert.equal(await core.handleEvent(msg('m2', 'hello?'), d), 'skipped:handed_over');
  assert.equal(d.sent.length, 1);
});

test('attachments without text get the please-type reply, not the chatbot', async () => {
  const d = deps();
  assert.equal(await core.handleEvent(msg('m1', '', { hasAttachment: true }), d), 'replied');
  assert.equal(d.sent[0].text, core.NON_TEXT_REPLY);
  assert.equal(d.chatCalls.length, 0);
});

test('per-customer hourly cap stops replies', async () => {
  const d = deps();
  for (let i = 0; i < core.MAX_BOT_REPLIES_PER_HOUR; i++) await core.handleEvent(msg(`m${i}`, `q ${i}`), d);
  assert.equal(d.sent.length, core.MAX_BOT_REPLIES_PER_HOUR);
  assert.equal(await core.handleEvent(msg('mx', 'one more'), d), 'skipped:rate_limited');
});

test('conversation history is passed oldest-first, without the current message', async () => {
  const d = deps();
  await core.handleEvent(msg('m1', 'first question'), d);
  await core.handleEvent(msg('m2', 'second question'), d);
  const h = d.chatCalls[1].conversationHistory;
  assert.equal(d.chatCalls[1].query, 'second question');
  assert.deepEqual(h.map((x) => x.role), ['user', 'assistant']);
  assert.equal(h[0].content, 'first question');
});

test('a failed send marks both rows failed and does not throw', async () => {
  const d = deps({ send: async () => { throw new Error('graph down'); } });
  assert.equal(await core.handleEvent(msg('m1', 'hi'), d), 'failed');
  assert.equal(d.store.rows.find((r) => r.mid === 'm1').status, 'failed');
});
