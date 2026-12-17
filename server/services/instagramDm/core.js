'use strict';

// Pure logic for Instagram DM auto-replies. No DB, no network: everything with a
// side effect arrives through `deps`, so the rules in README.md are unit-testable.

const crypto = require('crypto');

const HOUR = 60 * 60 * 1000;
const HUMAN_PAUSE_MS = 12 * HOUR;
const HANDOVER_PAUSE_MS = 24 * HOUR;
const ECHO_MATCH_MS = 2 * 60 * 1000;
const MAX_BOT_REPLIES_PER_HOUR = 20;
const MAX_REPLY_CHARS = 1000; // Graph API text limit for Instagram messages
const MAX_INBOUND_CHARS = 2000; // same ceiling as the website chatbot's query
const HISTORY_TURNS = 10;

const NON_TEXT_REPLY =
  "Thanks for reaching out! I can only read typed messages here — please type what you're looking for (e.g. \"Hennessy VS price\") and I'll help right away.";
const HANDOVER_REPLY =
  "No problem — I've passed your message to our team and someone will reply here as soon as possible. 🙏";
const ERROR_REPLY =
  'Sorry, something went wrong on our end. Please try again in a moment, or browse https://drinksharbour.com';

const HUMAN_RE = /\b(human|real person|agent|customer (care|service|support)|speak (to|with) (someone|a person|staff)|talk (to|with) (someone|a person|staff))\b/i;

/** HMAC-SHA256 of the exact bytes Meta sent, compared in constant time. */
function verifySignature(rawBody, header, secret) {
  if (!secret || !Buffer.isBuffer(rawBody) || typeof header !== 'string') return false;
  if (!header.startsWith('sha256=')) return false;
  const expected = 'sha256=' + crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const a = Buffer.from(header, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Webhook body → flat list of message events. Anything that is not a message
 * (reads, reactions, deletes, postbacks) is dropped.
 * Echo = a message our own account sent (by this server or a human in the app).
 */
function parseWebhook(body, { businessId } = {}) {
  if (!body || (body.object !== 'instagram' && body.object !== 'page')) return [];
  const out = [];
  for (const entry of Array.isArray(body.entry) ? body.entry : []) {
    for (const m of Array.isArray(entry?.messaging) ? entry.messaging : []) {
      const msg = m?.message;
      if (!msg || typeof msg.mid !== 'string' || msg.is_deleted || msg.is_unsupported) continue;
      const senderId = m.sender?.id;
      const recipientId = m.recipient?.id;
      if (!senderId || !recipientId) continue;
      const isEcho = msg.is_echo === true || (businessId && senderId === businessId);
      out.push({
        type: isEcho ? 'echo' : 'message',
        mid: msg.mid,
        customerId: String(isEcho ? recipientId : senderId),
        text: typeof msg.text === 'string' ? msg.text.trim().slice(0, MAX_INBOUND_CHARS) : '',
        hasAttachment: Array.isArray(msg.attachments) && msg.attachments.length > 0,
        timestamp: Number(m.timestamp) || Date.now(),
      });
    }
  }
  return out;
}

const wantsHuman = (text) => HUMAN_RE.test(text || '');

function plain(text) {
  return String(text || '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')            // images
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '$1 ($2)') // links → "text (url)"
    .replace(/\*\*|__|`/g, '')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const naira = (n) => (Number.isFinite(Number(n)) && Number(n) > 0 ? `₦${Math.round(Number(n)).toLocaleString('en-NG')}` : '');

/** Chatbot result → one plain-text DM ≤ 1000 chars, with up to 3 product links. */
function formatReply(result, { siteUrl = 'https://drinksharbour.com' } = {}) {
  const base = siteUrl.replace(/\/+$/, '');
  const body = plain(result?.response) || ERROR_REPLY;
  const lines = (Array.isArray(result?.products) ? result.products : [])
    .filter((p) => p && p.slug && p.name)
    .slice(0, 3)
    .map((p) => {
      const price = naira(p.minPrice);
      return `• ${p.name}${price ? ` — from ${price}` : ''}\n${base}/product/${encodeURIComponent(p.slug)}`;
    });
  const links = lines.length ? `\n\n${lines.join('\n')}` : '';
  if (body.length + links.length <= MAX_REPLY_CHARS) return body + links;
  const room = MAX_REPLY_CHARS - links.length - 1;
  if (room > 200) return body.slice(0, room).trimEnd() + '…' + links;
  return body.slice(0, MAX_REPLY_CHARS - 1).trimEnd() + '…';
}

/**
 * Handle one parsed event. Returns a short outcome string (for logs/tests).
 * deps: { store, chatbot, send, now, autoReply, siteUrl, log }
 *   store.insert(row) → true | false (false = duplicate mid)
 *   store.update(mid, patch)
 *   store.recent(customerId, sinceDate, limit) → rows newest first
 *   store.countBotSince(customerId, sinceDate) → number
 *   store.findBotEcho(customerId, text, sinceDate) → row | null
 *   chatbot({ query, conversationHistory }) → { response, products }
 *   send(customerId, text) → { messageId }
 */
async function handleEvent(event, deps) {
  const { store, chatbot, send, autoReply = false, siteUrl } = deps;
  const now = deps.now ? deps.now() : new Date();
  const since = (ms) => new Date(now.getTime() - ms);

  if (event.type === 'echo') {
    // Our own outbound copy. If this server sent it, the pending/real bot row
    // already exists; otherwise a person typed it in the Instagram app.
    const ours = await store.findBotEcho(event.customerId, event.text, since(ECHO_MATCH_MS));
    if (ours) return 'echo_bot';
    const inserted = await store.insert({
      mid: event.mid, customerId: event.customerId, direction: 'out', author: 'human',
      text: event.text, status: 'sent', sentAt: now,
    });
    return inserted ? 'echo_human' : 'duplicate';
  }

  // Lock first: a retried webhook stops here.
  const inserted = await store.insert({
    mid: event.mid, customerId: event.customerId, direction: 'in', author: 'customer',
    text: event.text, status: 'received', sentAt: now,
  });
  if (!inserted) return 'duplicate';

  const skip = async (reason) => {
    await store.update(event.mid, { status: 'skipped', skipReason: reason });
    return `skipped:${reason}`;
  };

  if (!autoReply) return skip('auto_reply_off');

  const recent = await store.recent(event.customerId, since(HANDOVER_PAUSE_MS), 50);
  if (recent.some((r) => r.author === 'human' && new Date(r.sentAt) >= since(HUMAN_PAUSE_MS))) {
    return skip('human_active');
  }
  if (recent.some((r) => r.author === 'bot' && r.handover)) return skip('handed_over');
  if ((await store.countBotSince(event.customerId, since(HOUR))) >= MAX_BOT_REPLIES_PER_HOUR) {
    return skip('rate_limited');
  }

  let text;
  let handover = false;
  if (!event.text) {
    text = NON_TEXT_REPLY;
  } else if (wantsHuman(event.text)) {
    text = HANDOVER_REPLY;
    handover = true;
  } else {
    const history = recent
      .filter((r) => r.mid !== event.mid && r.text)
      .slice(0, HISTORY_TURNS)
      .reverse()
      .map((r) => ({ role: r.direction === 'in' ? 'user' : 'assistant', content: r.text }));
    let result;
    try {
      result = await chatbot({ query: event.text, conversationHistory: history });
    } catch (err) {
      deps.log?.('chatbot failed', err);
      result = null;
    }
    text = formatReply(result, { siteUrl });
  }

  // Record the bot row BEFORE sending, so the echo that follows is recognised as ours.
  const pendingMid = `pending:${event.mid}`;
  await store.insert({
    mid: pendingMid, customerId: event.customerId, direction: 'out', author: 'bot',
    text, status: 'sent', handover, sentAt: now,
  });
  try {
    const { messageId } = await send(event.customerId, text);
    if (messageId) await store.update(pendingMid, { mid: messageId });
    await store.update(event.mid, { status: 'replied' });
    return handover ? 'handover' : 'replied';
  } catch (err) {
    deps.log?.('send failed', err);
    await store.update(pendingMid, { status: 'failed' });
    await store.update(event.mid, { status: 'failed', skipReason: 'send_failed' });
    return 'failed';
  }
}

module.exports = {
  verifySignature,
  parseWebhook,
  wantsHuman,
  formatReply,
  handleEvent,
  NON_TEXT_REPLY,
  HANDOVER_REPLY,
  ERROR_REPLY,
  MAX_REPLY_CHARS,
  MAX_BOT_REPLIES_PER_HOUR,
};
