'use strict';
const { createHmac } = require('node:crypto');
const Order = require('../models/Order');
const { summarize } = require('./celebutOrders');

async function sweepUpdates() {
  const endpoint = process.env.CELEBUT_STATUS_WEBHOOK_URL;
  const secret = process.env.CELEBUT_STATUS_WEBHOOK_SECRET;
  if (!endpoint || !secret) return;
  const url = new URL(endpoint);
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Invalid Celebut status webhook URL');
  const now = new Date();
  const pending = {
    source: 'celebut',
    $or: [{ 'celebut.webhookAfter': null }, { 'celebut.webhookAfter': { $lte: now } }],
    $expr: { $gt: ['$updatedAt', { $ifNull: ['$celebut.webhookThrough', new Date(0)] }] },
  };
  const candidates = await Order.find(pending).sort('updatedAt').limit(20).select('_id').lean();
  for (const { _id } of candidates) {
    const retry = new Date(Date.now() + 5 * 60 * 1000);
    const order = await Order.findOneAndUpdate({ _id, ...pending }, {
      $set: { 'celebut.webhookAfter': retry },
    }, { new: true, timestamps: false });
    if (!order) continue;
    const timestamp = String(Math.floor(Date.now() / 1000));
    const eventId = order.orderNumber + ':' + order.updatedAt.toISOString();
    const body = JSON.stringify({ type: 'order.updated', eventId, data: await summarize(order) });
    const signature = createHmac('sha256', secret).update(timestamp + '.' + body).digest('hex');
    try {
      const response = await fetch(url, { method: 'POST', body, redirect: 'error',
        signal: AbortSignal.timeout(4000),
        headers: { 'Content-Type': 'application/json', 'X-DH-Timestamp': timestamp, 'X-DH-Signature': signature },
      });
      if (response.ok) await Order.updateOne({ _id, 'celebut.webhookAfter': retry },
        { $set: { 'celebut.webhookThrough': order.updatedAt, 'celebut.webhookAfter': null } },
        { timestamps: false });
    } catch { console.error('Celebut status callback pending retry', order.orderNumber); }
  }
}

module.exports = { sweepUpdates };
