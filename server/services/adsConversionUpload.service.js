'use strict';

// Offline conversion upload to Google Ads.
//
// Conversions are uploaded at FULFILMENT, not at checkout. An order placed in
// Abuja can still be cancelled, refused at the door, or refunded; uploading at
// checkout teaches Google to buy traffic that produces orders we never collect
// on. The value uploaded is contribution margin, not gross revenue — bidding
// on revenue pushes budget toward high-revenue, low-margin bottles.

const { CLICK_ID_WINDOW_DAYS, normaliseClickId } = require('./attribution.helpers');

// Statuses where the money is real enough to teach Google about.
const FULFILLED_STATUSES = new Set(['shipped', 'delivered']);

function selectUploadableOrders(orders, { now } = {}) {
  const at = now instanceof Date ? now : new Date();

  return (orders || []).filter((o) => {
    if (!o) return false;
    if (o.uploadedToAdsAt) return false;                    // already counted
    if (!FULFILLED_STATUSES.has(o.status)) return false;    // not money yet
    if (!normaliseClickId(o.clickId)) return false;         // not attributable

    const capturedAt = o.clickIdAt ? new Date(o.clickIdAt) : null;
    if (!capturedAt || Number.isNaN(capturedAt.getTime())) return false;

    const ageDays = (at.getTime() - capturedAt.getTime()) / 86_400_000;
    return ageDays >= 0 && ageDays <= CLICK_ID_WINDOW_DAYS;
  });
}

function buildConversionPayload(order, { conversionActionId }) {
  return {
    conversionAction: conversionActionId,
    gclid: order.clickId,
    clickIdType: order.clickIdType || 'gclid',
    conversionDateTime: new Date(order.createdAt).toISOString(),
    // Contribution, not gross. See the header note.
    conversionValue: Number(order.platformCommissionTotal) || 0,
    currencyCode: 'NGN',
    orderId: String(order._id),
  };
}

/**
 * Upload one at a time so a single rejection cannot lose the whole batch.
 * An order is marked uploaded only after Google accepts it, so a failure
 * retries on the next run rather than being silently dropped.
 */
async function uploadConversions({ orders, client, conversionActionId, now, markUploaded }) {
  const uploadable = selectUploadableOrders(orders, { now });
  let uploaded = 0;
  let failed = 0;
  const errors = [];

  for (const order of uploadable) {
    try {
      await client.uploadClickConversions(buildConversionPayload(order, { conversionActionId }));
      if (markUploaded) await markUploaded(order._id);
      uploaded += 1;
    } catch (err) {
      failed += 1;
      errors.push({ orderId: String(order._id), message: err.message });
    }
  }

  return {
    uploaded,
    failed,
    skipped: (orders || []).length - uploadable.length,
    errors,
  };
}

module.exports = {
  FULFILLED_STATUSES,
  selectUploadableOrders,
  buildConversionPayload,
  uploadConversions,
};
