'use strict';

const Order = require('../models/Order');
const { frontendBaseUrl, normalizeUrl } = require('../utils/frontendUrl');
const { sendEmail } = require('./email.service');

async function deliverAlert(id) {
  const to = process.env.CELEBUT_OPERATIONS_EMAIL || process.env.ADMIN_EMAIL;
  if (!to) return;
  const now = new Date();
  const retry = new Date(now.getTime() + 5 * 60 * 1000);
  // The order itself is the durable queue. A lease prevents concurrent sends.
  const order = await Order.findOneAndUpdate({
    _id: id, source: 'celebut', 'celebut.alertedAt': null, 'celebut.alertAfter': { $lte: now },
  }, { $set: { 'celebut.alertAfter': retry } }, { new: true, timestamps: false })
    .populate('items.warehouse', 'name').lean();
  if (!order) return;
  const admin = normalizeUrl(process.env.BACKEND_URL) || frontendBaseUrl();
  const link = `${admin}/ecommerce/orders/${order._id}`;
  const lines = order.items.map(item =>
    `${item.quantity} × ${item.productName} (${item.sizeName}) · ${item.warehouse?.name || 'See order for location'}`);
  const message = [
    `DrinksHarbour order ${order.orderNumber}`,
    `Celebut reference ${order.celebut.reference}`,
    ...lines,
    'Check the order for current settlement and fulfilment status.',
    link,
  ].join('\n');
  const result = await sendEmail({ to, subject: `New Celebut order ${order.orderNumber}`, text: message });
  if (!result.success || ['suppressed', 'dev-mode'].includes(result.messageId)) return;
  await Order.updateOne({ _id: id, 'celebut.alertAfter': retry }, {
    $set: { 'celebut.alertedAt': new Date() },
  }, { timestamps: false });
}

async function sweepAlerts() {
  const orders = await Order.find({
    source: 'celebut', 'celebut.alertedAt': null, 'celebut.alertAfter': { $lte: new Date() },
  }).sort('celebut.alertAfter').limit(30).select('_id').lean();
  for (const order of orders) {
    await deliverAlert(order._id).catch(() => console.error('Celebut alert retry failed', String(order._id)));
  }
}

module.exports = { deliverAlert, sweepAlerts };
