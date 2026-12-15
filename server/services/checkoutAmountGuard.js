'use strict';
//
// services/checkoutAmountGuard.js
//
// Server-side verification of a checkout total BEFORE money moves.
//
// The payment-initialisation endpoints used to trust the browser's amount:
// the charge went out for whatever total the client had computed, and only
// the order write — which happens AFTER the gateway captured the charge —
// recomputed the real total from the items. A stale cart, a repriced sale or
// a changed delivery quote meant the gateway receipt no longer matched the
// resolved order total ('Payment amount or currency does not match order'):
// money taken, no order.
//
// This guard recomputes the total from server-authoritative inputs and runs
// in the initialise/debit controllers BEFORE the charge is created, so a
// mismatch fails before the customer pays. It reuses the exact services the
// order write uses — cart.service.validateCartItems for the pricing pipeline,
// Coupon.calculateDiscount for the discount, calculateShipping +
// resolveFirstOrderPerk for the delivery fee. New payments also check that the
// customer saw the current fee before any money moves.
//
// Request context (sent by the checkout page alongside the amount):
//   items        [{ subProductId, sizeId, quantity, price }]
//   couponCode   applied coupon code, or null
//   shipping     { state, lga, coordinates? } — coordinates for distance quotes
//   shippingFee  the displayed (post-waiver) delivery fee
//   shippingInfo { baseFee, ... } — the pre-waiver fee the order write
//                recomputes the waiver against

const { CheckoutDeliveryQuoteError, ValidationError } = require('../utils/errors');
const { isParcelCheckoutRequest } = require('./delivery/parcelFlow');

const minor = (n) => Math.round(Number(n) * 100);

/** Rebuild the totals the order write will resolve, from server-priced data. */
async function resolveExpectedTotal({ items, couponCode, shipping, shippingFee, shippingInfo, user, req }) {
  const cartService = require('./cart.service');
  const Coupon = require('../models/Coupon');
  const { calculateShipping } = require('../data/shipping-zones');
  const { resolveFirstOrderPerk } = require('./firstOrderPerk.service');

  const lines = (items || []).map((item) => ({
    subProductId: item?.subProductId,
    sizeId:       item?.sizeId || null,
    quantity:     Math.max(1, Math.round(Number(item?.quantity) || 0)),
    price:        Number(item?.price) || 0,
  }));
  if (!lines.length) throw new ValidationError('Your cart is empty');

  // Same checkout-time pipeline the browser just ran, now server-side: an
  // unavailable listing, an out-of-stock size, a reduced quantity or a
  // repriced line fails the whole attempt here instead of after the charge.
  const results = await cartService.validateCartItems(lines, { checkout: true });
  for (const result of results) {
    if (result.status !== 'ok') {
      throw new ValidationError('Your cart has changed since this payment was started. Please review your cart and restart checkout.');
    }
  }
  // Mirror the order write: each line's subtotal is rounded before summing.
  const subtotal = results.reduce((sum, result, index) => sum + minor(result.currentPrice * lines[index].quantity), 0) / 100;

  // Coupon — same rules the order write applies (see controllers/order.controller.js).
  let discountTotal = 0;
  if (couponCode) {
    const coupon = await Coupon.findOne({ code: String(couponCode).toUpperCase() });
    if (!coupon) throw new ValidationError('Invalid or expired coupon code');
    const userId = user?._id || null;
    if (!userId && (coupon.allowedUsers?.length > 0 || coupon.firstPurchaseOnly)) {
      throw new ValidationError('Please sign in to use this coupon');
    }
    const eligibility = userId
      ? await coupon.canBeUsedBy(userId, { subtotal })
      : (coupon.isValid ? { canUse: true } : { canUse: false, reason: 'Invalid or expired coupon code' });
    if (!eligibility.canUse) throw new ValidationError(eligibility.reason || 'Invalid or expired coupon code');
    discountTotal = coupon.calculateDiscount(subtotal);
  }

  const deliveryState = shipping?.state;
  const deliveryLga   = shipping?.lga || shipping?.city || '';
  const quotedBaseFee = shippingInfo?.baseFee ?? shippingFee;
  if (typeof deliveryState !== 'string' || !deliveryState.trim() ||
      !Number.isSafeInteger(shippingFee) || shippingFee < 0 ||
      !Number.isSafeInteger(quotedBaseFee) || quotedBaseFee < 0) {
    throw new CheckoutDeliveryQuoteError();
  }
  // Match the order write's parcel scope and delivery-option contract.
  const parcelFlow = isParcelCheckoutRequest(shippingInfo, req);
  if (shippingInfo?.option && !parcelFlow) {
    throw new ValidationError('Choose doorstep delivery to continue this checkout.');
  }
  if (parcelFlow) {
    await require('./delivery/checkoutParcel.service').verifyParcelCheckoutRate({
      items: lines, state: deliveryState, lga: deliveryLga, subtotal, quotedBaseFee,
      option: shippingInfo?.option, pickupPoint: shippingInfo?.pickupPoint,
    });
  } else {
    const zoneQuote = calculateShipping(deliveryState, deliveryLga, subtotal);
    const quotedByDistance = shippingInfo?.source === 'google';
    // A zone quote with coordinates may have been a fallback while road pricing was unavailable.
    const recheckDistance = quotedByDistance || (shippingInfo?.source === 'zone' && shipping?.coordinates);
    const distanceQuote = recheckDistance && !zoneQuote.isFree
      ? await require('./delivery/distanceShippingQuote').getCheckoutDistanceShippingQuote({
          items: lines, shipping, subtotal,
        }).catch(() => null)
      : null;
    const currentQuote = distanceQuote ?? (quotedByDistance && !zoneQuote.isFree ? null : zoneQuote);
    if (!currentQuote || quotedBaseFee !== currentQuote.fee) throw new CheckoutDeliveryQuoteError();
  }
  const perk = await resolveFirstOrderPerk({
    user: user || null, subtotal, state: deliveryState, baseFee: quotedBaseFee,
  });
  const resolvedShippingFee = perk?.eligible ? perk.payableFee : quotedBaseFee;
  if (resolvedShippingFee !== shippingFee) {
    if (shippingFee < quotedBaseFee || resolvedShippingFee < quotedBaseFee) {
      throw new CheckoutDeliveryQuoteError('Your delivery discount has changed. Please refresh your delivery quote and try again.');
    }
    throw new CheckoutDeliveryQuoteError();
  }

  return {
    subtotal,
    discountTotal,
    shippingFee: resolvedShippingFee,
    expectedTotal: Math.round((subtotal - discountTotal + resolvedShippingFee) * 100) / 100,
  };
}

/**
 * Verify that the amount about to be charged equals the server-resolved
 * checkout total. Throws a customer-actionable ValidationError on any
 * mismatch; returns the resolved totals when the amount is sound.
 *
 * The match must be exact to the kobo: the order write later requires the
 * gateway receipt and the resolved order total to agree exactly, so a loose
 * tolerance here would only move the failure to after the charge. Both sides
 * round per line, so an honest checkout matches; anything else is a stale
 * cart or a manipulated amount, and neither may be charged.
 */
async function verifyCheckoutAmount(context) {
  const { amount } = context;
  const amountMinor = minor(amount);
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) throw new ValidationError('A valid payment amount is required');

  const totals = await resolveExpectedTotal(context);
  if (minor(totals.expectedTotal) !== amountMinor) {
    throw new ValidationError('Your order total has changed. Please review your cart and restart checkout.');
  }
  return totals;
}

module.exports = { verifyCheckoutAmount };
