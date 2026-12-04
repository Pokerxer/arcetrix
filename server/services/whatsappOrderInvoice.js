// server/services/whatsappOrderInvoice.js
'use strict';
//
// Invoice + payment settlement for manual (WhatsApp) marketplace orders.
//
// The order already exists (created unpaid by platform staff through the
// normal checkout pipeline). This module:
//   1. issues a token-gated invoice with a hosted page URL,
//   2. initializes a gateway charge bound to that order (claim.order), and
//   3. attaches a VERIFIED gateway receipt to the order — the only way a
//      manual order becomes paid. updatePaymentStatus's cash/COD-only
//      mark_paid rule is untouched by design: electronic settlement always
//      carries gateway evidence.
//
// The payer is a guest (or a customer who never authenticates), so the
// verification gate is the invoice TOKEN, not a user session. Claims are
// bound to the order at issuance (claim.order) and every verification
// asserts that binding fail-closed.

const crypto = require('node:crypto');
const mongoose = require('mongoose');
const Claim = require('../models/MarketplacePaymentClaim');
const Order = require('../models/Order');
const { KORAPAY_MINIMUM, minor, collectedMinor, balanceMinor, matchesReceipt } = require('./whatsappInvoiceBalance');
const { ValidationError, NotFoundError, ConflictError } = require('../utils/errors');

// The active storefront gateway (korapay today, paystack if ever re-enabled).
const activeProvider = () => (require('./payment.service').ACTIVE_GATEWAY === 'paystack' ? 'paystack' : 'korapay');

// Claims from trust.initialize expire in 24h — tuned for one checkout session.
// An invoice may sit unpaid for days, so issuance extends the expiry. Beyond
// that window the claim needs reconciliation; the admin re-issues (new attempt).
const INVOICE_CLAIM_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const invoiceFields = invoice => invoice?.toObject?.() ?? invoice ?? {};

function invoiceUrl(order) {
  return require('../utils/frontendUrl').publicMarketplaceUrl(`/invoice/${order._id}?token=${order.invoice.token}`);
}

async function sendInvoiceMessages(order, url, paymentUrl = url) {
  const customer = {
    firstName: order.shippingAddress?.fullName?.split(' ')[0] || '',
    lastName: order.shippingAddress?.fullName?.split(' ').slice(1).join(' ') || '',
    email: order.shippingAddress?.email,
    phone: order.shippingAddress?.phone,
  };
  const text =
    `Hello ${customer.firstName || 'there'},\n\n` +
    `Here is your DrinksHarbour invoice for order ${order.orderNumber}.\n` +
    `Total: ₦${Number(order.totalAmount).toLocaleString()}\n` +
    (paymentUrl === url ? '' : `View invoice: ${url}\n`) +
    `Pay securely here: ${paymentUrl}\n\n` +
    `Thank you for shopping with DrinksHarbour.`;
  // Fire-and-forget per the platform notification convention.
  void Promise.allSettled([
    customer.phone
      ? require('./whatsapp.service').sendWhatsAppLongMessage(customer.phone, text)
      : Promise.resolve(),
    customer.email
      ? require('./email.service').sendEmail({
          to: customer.email,
          subject: `Invoice for order ${order.orderNumber} — DrinksHarbour`,
          text,
          html: `<p>Hello ${customer.firstName || 'there'},</p><p>Your invoice for order <strong>${order.orderNumber}</strong> totals <strong>₦${Number(order.totalAmount).toLocaleString()}</strong>.</p>${paymentUrl === url ? '' : `<p><a href="${url}">View invoice</a>.</p>`}<p><a href="${paymentUrl}">Pay securely online</a>.</p>`,
        })
      : Promise.resolve(),
  ]).then((results) => {
    results.forEach((r, i) => { if (r.status === 'rejected') console.error(`❌ Invoice message ${i} failed:`, r.reason?.message); });
  });
  return customer;
}

/**
 * Issue (or re-send) the invoice for an unpaid manual order.
 * Idempotent while the bound charge is live; `force` mints a fresh attempt
 * (new reference) when the previous charge expired or failed.
 */
async function issueInvoice(orderId, actor, { force = false, provider: requestedProvider, send = true, customerId, amount, preferCustomerLink = false } = {}) {
  if (!actor?._id) throw new ValidationError('Issuer required');
  const lookup = customerId
    ? Order.findOne({ _id: orderId, user: customerId, tenant: null, source: 'manual', originChannel: 'whatsapp' })
    : Order.findById(orderId);
  let order = await lookup.populate('items.tenant', 'name');
  if (!order || order.businessQuote) throw new NotFoundError('Order not found');
  if (order.paymentStatus !== 'pending') throw new ConflictError('Only an unpaid order can receive a payment link');
  if (['cancelled', 'failed', 'refunded'].includes(order.status)) throw new ConflictError('Order is cancelled');
  if (order.source !== 'manual') throw new ValidationError('Invoices are issued for manual orders');

  const balance = balanceMinor(order);
  const requestedMinor = amount === undefined ? balance : minor(amount);
  if (!Number.isSafeInteger(requestedMinor) || requestedMinor < 1 || requestedMinor > balance ||
      (amount !== undefined && (typeof amount !== 'number' || Number(amount.toFixed(2)) !== amount))) {
    throw new ValidationError('Enter a payment amount up to the remaining balance');
  }
  if (customerId && requestedMinor < minor(KORAPAY_MINIMUM)) {
    throw new ValidationError(`KoraPay payments start at ₦${KORAPAY_MINIMUM}`);
  }
  if (customerId && balance > requestedMinor && balance - requestedMinor < minor(KORAPAY_MINIMUM)) {
    throw new ValidationError(`Pay in full or leave at least ₦${KORAPAY_MINIMUM} for the next payment`);
  }
  const reviewedProvider = order.channelSnapshot?.paymentOwner?.provider;
  const provider = requestedProvider || order.invoice?.provider ||
    (['korapay', 'paystack'].includes(reviewedProvider) ? reviewedProvider : activeProvider());
  const claimId = (reference) => `${provider}:platform:${reference}`;

  if (preferCustomerLink && order.originChannel === 'whatsapp' && !order.tenant && order.currency === 'NGN') {
    const customerPaymentUrl = await require('./customerPaymentLink').get(order.user);
    if (customerPaymentUrl) {
      const resendOnly = !!order.invoice?.token;
      if (send && !resendOnly) {
        const initialized = await Order.findOneAndUpdate({ _id: orderId, 'invoice.token': null }, {
          $set: { invoice: { token: crypto.randomBytes(24).toString('hex'), issuedAt: new Date(), issuedBy: actor._id } },
        }, { new: true });
        order = initialized ?? await Order.findById(orderId);
        if (!order?.invoice?.token) throw new ConflictError('The invoice changed. Refresh the order and try again.');
      }
      if (send) await sendInvoiceMessages(order, invoiceUrl(order), customerPaymentUrl);
      await require('./orderAccess').audit(order, actor, send ? 'whatsapp_order_invoice_issued' : 'whatsapp_customer_link_retrieved');
      return { order, invoiceUrl: order.invoice?.token ? invoiceUrl(order) : null,
        customerPaymentUrl, authorizationUrl: null, resendOnly };
    }
  }

  const previousToken = order.invoice?.token || null;
  if (!previousToken) {
    order.invoice = { token: crypto.randomBytes(24).toString('hex'), attempt: 0 };
  }

  // Live charge → re-send the same link (no new money movement).
  if (!force && order.invoice.paymentReference) {
    const existingId = `${order.invoice.provider || provider}:platform:${order.invoice.paymentReference}`;
    const existing = await Claim.findById(existingId).lean();
    if (customerId && (existing?.state === 'needs_review' ||
        (existing?.state === 'uncertain' && existing.issue !== 'Gateway rejected initialization'))) {
      throw new ConflictError('An earlier checkout needs reconciliation. Contact DrinksHarbour for help.');
    }
    if (existing && ['ready', 'initializing'].includes(existing.state) &&
        existing.expiresAt && new Date(existing.expiresAt) > new Date() &&
        (customerId || !collectedMinor(order) || minor(existing.amount) === balance)) {
      if (existingId !== claimId(order.invoice.paymentReference)) {
        throw new ConflictError('This order already has an active payment link with another provider');
      }
      if (customerId && minor(existing.amount) > balance) {
        throw new ConflictError('An earlier checkout exceeds the current balance. Contact DrinksHarbour to reconcile it.');
      }
      if (amount !== undefined && minor(existing.amount) !== requestedMinor) {
        throw new ConflictError(`This order already has an active checkout for ₦${Number(existing.amount).toLocaleString('en-NG')}. Use that amount or try again after the checkout expires.`);
      }
      if (existing.channelSnapshot || order.channelSnapshot) {
        require('./marketCommitment').assertBinding(existing.channelSnapshot, order.channelSnapshot);
      }
      if (!existing.initialization?.authorizationUrl) throw new ConflictError('Payment link is still being prepared');
      const url = invoiceUrl(order);
      if (send) await sendInvoiceMessages(order, url);
      await require('./orderAccess').audit(order, actor, send ? 'whatsapp_order_invoice_resent' : 'whatsapp_korapay_link_retrieved');
      return { order, invoiceUrl: url, authorizationUrl: existing.initialization?.authorizationUrl || null, resendOnly: true };
    }
  }

  // The attempt counter MUST be persisted BEFORE the gateway call: a failed
  // initialization (mock down, network error, provider 500) leaves the claim
  // uncertain, and trust.initialize refuses the same requestKey forever. If
  // the attempt only survived a successful save, every retry — including
  // force — would rebuild the same requestKey and hit that stale claim.
  const previousAttempt = order.invoice.attempt || 0;
  const previousReference = order.invoice.paymentReference || null;
  const attempt = force || previousReference ? previousAttempt + 1 : previousAttempt || 1;
  order.invoice = {
    ...invoiceFields(order.invoice),
    attempt,
    provider,
    ...(customerId ? { paymentReference: undefined } : {}),
    ...(order.invoice.issuedAt ? {} : { issuedAt: new Date(), issuedBy: actor._id }),
  };
  if (customerId) {
    const receiptCount = order.whatsappPaymentReceipts?.length ?? 0;
    const result = await Order.updateOne({
      _id: orderId, user: customerId, paymentStatus: 'pending',
      status: { $nin: ['cancelled', 'failed', 'refunded'] },
      'invoice.token': previousToken,
      'invoice.paymentReference': previousReference,
      'invoice.attempt': previousAttempt ? previousAttempt : { $in: [null, 0] },
      [`whatsappPaymentReceipts.${receiptCount}`]: { $exists: false },
    }, { $set: { invoice: invoiceFields(order.invoice) } });
    if (!result.matchedCount) throw new ConflictError('The order changed. Refresh your balance and try again.');
  } else {
    await order.save();
  }

  const requestKey = `dhwo-${order._id}-v${attempt}`;
  const trust = require('./marketplacePaymentTrust');
  const payer = { _id: order.placedBy || order.invoice.issuedBy || actor._id };
  const result = await trust.initialize(
    provider, payer, requestedMinor / 100, order.currency,
    order.shippingAddress?.email, {
      customerName: order.shippingAddress?.fullName,
      customerPhone: order.shippingAddress?.phone,
    }, requestKey, {
      orderId: String(order._id),
      orderChannelSnapshot: order.channelSnapshot,
      callbackUrl: order.invoice.token ? invoiceUrl(order) : undefined,
    },
  ).catch(async error => {
    if (customerId && error.code === 'KORAPAY_INITIALIZATION_REJECTED') {
      // A definitive gateway rejection can be retried with a new amount.
      await Order.updateOne({ _id: orderId, 'invoice.attempt': attempt, 'invoice.token': order.invoice.token },
        { $set: { 'invoice.paymentReference': trust.checkoutReference(provider, payer, requestKey) } });
      if (error.gatewayCode === 'AA021') {
        throw new ValidationError('This amount is outside the KoraPay limit. Enter a smaller installment or contact DrinksHarbour.');
      }
    }
    throw error;
  });

  // Bind the claim to THIS order (webhook + verification both assert it) and
  // extend the claim window to invoice timescales.
  await Claim.updateOne(
    { _id: claimId(result.reference) },
    { $set: { order: order._id, expiresAt: new Date(Date.now() + INVOICE_CLAIM_TTL_MS) } },
  );

  order.invoice = {
    ...invoiceFields(order.invoice),
    issuedAt: new Date(),
    issuedBy: actor._id,
    paymentReference: result.reference,
  };
  if (customerId) {
    await Order.updateOne({ _id: orderId, 'invoice.attempt': attempt, 'invoice.token': order.invoice.token },
      { $set: { 'invoice.paymentReference': result.reference } });
  } else {
    await order.save();
  }
  const url = invoiceUrl(order);
  if (send) await sendInvoiceMessages(order, url);
  await require('./orderAccess').audit(order, actor, send ? 'whatsapp_order_invoice_issued' : 'whatsapp_korapay_link_generated');
  console.log(`🧾 Invoice issued for ${order.orderNumber} → ${provider} (attempt ${attempt})`);
  return { order, invoiceUrl: url, authorizationUrl: result.authorizationUrl || null, resendOnly: false };
}

/** Hash-compare so token length never leaks through timing. */
function tokenMatches(invoice, provided) {
  if (!invoice?.token || typeof provided !== 'string' || !provided) return false;
  const a = crypto.createHash('sha256').update(String(invoice?.token || '')).digest();
  const b = crypto.createHash('sha256').update(String(provided || '')).digest();
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Public, token-gated payload for the hosted invoice page. */
async function publicInvoice(orderId, token) {
  const order = await Order.findById(orderId)
    .populate('items.product', 'name')
    .populate('items.size', 'displayName size')
    .lean();
  if (!order || !tokenMatches(order.invoice, token)) throw new NotFoundError('Invoice not found');

  const amountPaid = order.paymentStatus === 'paid' ? order.totalAmount : collectedMinor(order) / 100;
  const balanceDue = order.paymentStatus === 'paid' ? 0 : balanceMinor(order) / 100;
  let pay = null;
  const collectible = order.paymentStatus === 'pending' && !['cancelled', 'failed', 'refunded'].includes(order.status);
  let payState = order.paymentStatus === 'paid' ? 'paid' : collectible ? 'unpaid' : 'closed';
  if (collectible && order.invoice?.paymentReference) {
    const row = await Claim.findById(`${order.invoice.provider || 'korapay'}:platform:${order.invoice.paymentReference}`).lean();
    if (row && row.state === 'ready' && row.initialization?.authorizationUrl && row.expiresAt && new Date(row.expiresAt) > new Date() &&
        (!amountPaid || minor(row.amount) === minor(balanceDue))) {
      pay = { authorizationUrl: row.initialization?.authorizationUrl || null };
      payState = 'ready';
    } else if (row) {
      payState = 'stale'; // admin must re-issue
    }
  }

  if (collectible && order.originChannel === 'whatsapp' && !order.tenant && order.currency === 'NGN') {
    const customerPaymentUrl = await require('./customerPaymentLink').get(order.user);
    if (customerPaymentUrl) {
      pay = { authorizationUrl: customerPaymentUrl };
      payState = 'ready';
    }
  }

  const items = (order.items || []).map((i) => ({
    name: i.product?.name || i.productName || i.name || 'Item',
    size: i.size?.displayName || i.size?.size || null,
    quantity: i.quantity,
    unitPrice: i.priceAtPurchase,
    itemSubtotal: i.itemSubtotal,
  }));

  const receipts = order.whatsappPaymentReceipts || [];
  const recordedPayments = receipts.length ? receipts : order.paymentStatus === 'paid' ? [{
    ...order.paymentDetails, reference: order.paymentDetails?.reference || order.paymentReference,
    paidAt: order.paymentDetails?.paidAt || order.paidAt,
    channel: order.paymentDetails?.channel || order.paymentMethod, amount: order.totalAmount,
  }] : [];

  return {
    orderId: String(order._id),
    orderNumber: order.orderNumber,
    customer: {
      name: order.shippingAddress?.fullName || '',
      phone: order.shippingAddress?.phone || '',
    },
    items,
    // Presentation layout (WhatsApp builder): sections/notes + per-line
    // descriptions. Product rows reference `items` by index — the payload's
    // items array is index-aligned with order.items.
    printLines: order.printLines ?? null,
    subtotal: order.subtotal,
    discountTotal: order.discountTotal,
    shippingFee: order.shippingFee,
    totalAmount: order.totalAmount,
    amountPaid,
    balanceDue,
    payments: recordedPayments.map(receipt => ({
      reference: receipt.transactionId || receipt.reference,
      method: receipt.method,
      channel: receipt.channel,
      paidAt: receipt.paidAt,
      amount: receipt.amount,
    })),
    currency: order.currency,
    paymentStatus: order.paymentStatus,
    issuedAt: order.invoice?.issuedAt || null,
    pay,
    payState,
  };
}

/** Shared settlement core — verified gateway receipt → paid order. */
async function boundPaymentProof(order, provider, reference) {
  const claim = await Claim.findById(`${provider}:platform:${reference}`).lean();
  if (!claim || claim.provider !== provider || claim.account !== 'platform') {
    throw new NotFoundError('Payment not found');
  }
  // Fail closed: only a claim BOUND to this order at issuance can settle it.
  if (!claim.order || String(claim.order) !== String(order._id)) {
    throw new NotFoundError('Payment not found');
  }
  const actor = { _id: claim.user }; // the platform issuer who initialized the charge
  // Verify against the amount of this specific charge. The transaction below
  // checks it against the current order balance before allocating the receipt.
  return require('./marketplacePaymentTrust').evidence({ method: provider, reference }, actor, {
    _id: order._id, totalAmount: claim.amount, currency: order.currency,
  });
}

async function settleWithReceipt(order, provider, reference, { proof: verifiedProof, externalCustomerEmail } = {}) {
  const proof = verifiedProof ?? await boundPaymentProof(order, provider, reference);
  const session = await mongoose.startSession();
  let saved;
  let accepted = false;
  try {
    await session.withTransaction(async () => {
      accepted = false;
      saved = await Order.findById(order._id).session(session);
      if (!saved) throw new NotFoundError('Order not found');
      const receipts = saved.whatsappPaymentReceipts || [];
      if (receipts.some(receipt => matchesReceipt(receipt, reference) ||
          matchesReceipt(receipt, proof.receipt.transactionId))) {
        accepted = true;
        return;
      }
      if (saved.paymentStatus === 'paid') {
        if (saved.paymentReference !== reference) throw new ConflictError('Order already has another receipt');
        accepted = true;
        return; // idempotent replay
      }
      if (['cancelled', 'refunded', 'failed'].includes(saved.status) || saved.paymentStatus !== 'pending') {
        await Claim.updateOne({ _id: proof.identity },
          { $set: { state: 'needs_review', issue: 'Late payment after stock release' } }, { session });
        return;
      }
      if (externalCustomerEmail) {
        if (normalizedEmail(saved.shippingAddress?.email) !== externalCustomerEmail) {
          throw new ConflictError('Order customer changed during payment verification');
        }
        const { transactionId } = proof.receipt;
        const prior = await Claim.findById(proof.identity).session(session).lean();
        if (prior) throw new ConflictError('Payment is already linked or requires reconciliation');
        const references = [...new Set([reference, transactionId])];
        if (await Order.exists({
          _id: { $ne: saved._id },
          $or: ['paymentReference', 'paymentDetails.reference', 'paymentDetails.transactionId']
            .map(field => ({ [field]: { $in: references } })),
        }).session(session)) throw new ConflictError('Payment already funds another order');
      }
      const amount = minor(proof.receipt.amount);
      const balance = balanceMinor(saved);
      if (!Number.isSafeInteger(amount) || amount < 1 || proof.receipt.currency !== saved.currency) {
        throw new ConflictError('Payment amount or currency does not match order');
      }
      if (amount > balance) throw new ConflictError('Payment exceeds the remaining order balance');
      if (amount < balance && saved.originChannel !== 'whatsapp') {
        throw new ConflictError('Payment does not cover this order');
      }
      const paidInFull = amount === balance;
      const priorOrder = await require('./marketplacePaymentTrust').claimReceipt(proof, saved, session);
      if (priorOrder && String(priorOrder._id) !== String(saved._id)) {
        throw new ConflictError('Payment already funds another order');
      }
      if (!paidInFull || receipts.length) {
        saved.set({ whatsappPaymentReceipts: [...receipts, proof.receipt] });
      }
      const paymentMethod = require('../utils/paymentMethods').normalizePaymentMethod(proof.receipt.channel);
      if (paidInFull) saved.set({
        paymentStatus: 'paid',
        status: saved.status === 'pending' ? 'confirmed' : saved.status,
        paidAt: proof.receipt.paidAt,
        paymentDetails: proof.receipt,
        ...(paymentMethod ? { paymentMethod } : {}),
        paymentReference: proof.receipt.reference,
      });
      saved.$locals.deferAccounting = true;
      await saved.save({ session });
      accepted = true;
      if (paidInFull && saved.source === 'manual' && saved.originChannel === 'whatsapp') {
        await require('./platformLoyalty.service').earnPaidMarketplaceOrder(saved, { session });
      }
    });
  } catch (error) {
    if (externalCustomerEmail && error.code === 11000) throw new ConflictError('Payment is already linked or verification is in progress');
    throw error;
  } finally {
    await session.endSession();
  }
  if (!accepted) throw new ConflictError('Late payment requires reconciliation; stock was not reacquired');
  if (saved.paymentStatus === 'paid') await require('./accounting.orders').captureOrderAccounting(saved);
  return saved;
}

/** Verify a gateway charge and attach it to the manual order. */
async function verifyAndAttach(orderId, reference) {
  if (typeof reference !== 'string' || !reference) throw new ValidationError('Payment reference required');
  const order = await Order.findById(orderId);
  if (!order || order.businessQuote) throw new NotFoundError('Order not found');
  const provider = order.invoice?.provider || activeProvider();
  const saved = await settleWithReceipt(order, provider, reference);
  if (saved.paymentStatus === 'paid') await notifyPaid(saved, {
    firstName: saved.shippingAddress?.fullName?.split(' ')[0] || '',
    lastName: saved.shippingAddress?.fullName?.split(' ').slice(1).join(' ') || '',
    email: saved.shippingAddress?.email,
    phone: saved.shippingAddress?.phone,
  });
  return saved;
}

const normalizedEmail = value => typeof value === 'string' ? value.trim().toLowerCase() : '';

/** Staff-only reconciliation of a Kora reference or dashboard transaction ID. */
async function verifyKorapayForOrder(orderId, input, actor) {
  const reference = typeof input === 'string' ? input.trim() : '';
  if (!/^[a-z0-9_-]{1,128}$/i.test(reference)) throw new ValidationError('Enter a valid KoraPay transaction ID or reference');
  const order = await Order.findById(orderId);
  if (!order || order.source !== 'manual' || order.originChannel !== 'whatsapp') {
    throw new NotFoundError('WhatsApp order not found');
  }
  if (order.whatsappPaymentReceipts?.some(receipt => matchesReceipt(receipt, reference))) return order;
  if (order.paymentStatus === 'paid' && order.paymentDetails?.method === 'korapay' &&
      [order.paymentReference, order.paymentDetails?.transactionId].includes(reference)) return order;
  if (order.paymentStatus !== 'pending' || ['cancelled', 'failed', 'refunded'].includes(order.status)) {
    throw new ConflictError('This order cannot accept a payment');
  }

  const { success, data, message } = await require('./payment.service').verifyKorapayCharge(reference);
  if (!success || !data) throw new ConflictError(message || 'KoraPay has not confirmed payment');
  if (![data.reference, data.transactionId].includes(reference)) {
    throw new ConflictError('KoraPay returned a different transaction');
  }
  const metadata = data.metadata || {};
  if ((metadata.orderId && String(metadata.orderId) !== String(order._id)) || metadata.purpose ||
      (metadata.paymentAccount && metadata.paymentAccount !== 'platform')) {
    throw new ConflictError('This payment belongs to another order or payment purpose');
  }
  if (!Number.isFinite(data.amount) || data.amount <= 0 ||
      String(data.currency).toUpperCase() !== order.currency) {
    throw new ConflictError('Payment amount or currency does not match order');
  }

  const candidate = metadata.reference || data.reference;
  const identity = `korapay:platform:${candidate}`;
  const claim = await Claim.findById(identity).lean();
  let saved;
  if (claim) {
    const proof = await boundPaymentProof(order, 'korapay', candidate);
    if (reference !== candidate && proof.receipt.transactionId !== reference &&
        proof.receipt.transactionId !== data.transactionId) {
      throw new ConflictError('Transaction ID does not match the order payment');
    }
    saved = await settleWithReceipt(order, 'korapay', candidate, { proof });
  } else {
    // Dashboard payments have no checkout claim. Match the purchaser to the
    // provider receipt before attaching it to an order.
    const customerEmail = normalizedEmail(data.customerEmail);
    if (metadata.kind || metadata.reference || !customerEmail ||
        customerEmail !== normalizedEmail(order.shippingAddress?.email) || !/^[a-z0-9_-]{1,128}$/i.test(candidate)) {
      throw new ConflictError('Payment is not linked to this order or its customer email');
    }
    const channelSnapshot = await require('./marketCommitment').collectionSnapshot('korapay', order.currency);
    const receipt = {
      method: 'korapay', reference: candidate, transactionId: data.transactionId || candidate,
      amount: data.amount, currency: order.currency, paidAt: data.paidAt, channel: data.channel,
    };
    const receiptIdentity = `korapay:platform:${receipt.transactionId}`;
    saved = await settleWithReceipt(order, 'korapay', candidate, {
      externalCustomerEmail: customerEmail,
      proof: { identity: receiptIdentity, claim: { user: actor._id, channelSnapshot }, receipt },
    });
  }
  await require('./orderAccess').audit(saved, actor, 'whatsapp_korapay_payment_verified');
  return saved;
}

/** Webhook branch — marketWebhook.settle routes manual orders here. */
async function settleFromWebhook(order, provider, reference) {
  return settleWithReceipt(order, provider, reference);
}

/** Post-settlement customer receipt (mirrors checkout's confirmation block). */
async function notifyPaid(order, customer) {
  try {
    await Promise.allSettled([
      require('./email.service').sendOrderConfirmationToCustomer(order, customer),
      require('./sms.service').sendOrderConfirmationSMS(order, customer),
      require('./whatsapp.service').sendOrderConfirmationWhatsApp(order, customer),
    ]);
    await require('./orderAccess').audit(order, { _id: order.placedBy, role: 'super_admin' }, 'whatsapp_order_paid');
  } catch (err) {
    console.error('❌ Manual-order paid notifications failed:', err.message);
  }
}

module.exports = { issueInvoice, publicInvoice, verifyAndAttach, verifyKorapayForOrder, settleFromWebhook, notifyPaid };
