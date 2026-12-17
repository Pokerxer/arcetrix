'use strict';

const { verifySignature } = require('../services/instagramDm/core');
const instagramDm = require('../services/instagramDm');

/** GET — Meta's one-time subscription check (hub.challenge echo). */
function verify(req, res) {
  const { verifyToken } = instagramDm.config();
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  if (verifyToken && mode === 'subscribe' && token === verifyToken && typeof challenge === 'string') {
    return res.status(200).type('text/plain').send(challenge);
  }
  return res.sendStatus(403);
}

/**
 * POST — message events. Signature on the raw bytes first; then the replies are
 * produced before the 200 so the serverless function is not frozen mid-reply.
 * Meta retries on timeout; the unique `mid` makes a retry a no-op.
 */
async function receive(req, res) {
  const { appSecret } = instagramDm.config();
  if (!verifySignature(req.rawBody, req.headers['x-hub-signature-256'], appSecret)) {
    return res.sendStatus(401);
  }
  try {
    await instagramDm.processWebhook(req.body);
  } catch (err) {
    console.error('[instagramDm] webhook failed:', err?.message || err);
  }
  // Always 200 once authenticated: a 5xx would only make Meta retry and, after
  // enough failures, disable the subscription.
  return res.sendStatus(200);
}

module.exports = { verify, receive };
