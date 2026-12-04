'use strict';

const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');
const Quote = require('../models/WhatsAppQuotation');
const Claim = require('../models/MarketplacePaymentClaim');
const Order = require('../models/Order');
const BusinessRequest = require('../models/BusinessRequest');
const AuditLog = require('../models/AuditLog');
const trust = require('./marketplacePaymentTrust');
const { normalizePaymentMethod } = require('../utils/paymentMethods');
const { frontendUrl } = require('../utils/frontendUrl');
const { fulfilmentHtml, paymentHtml } = require('./businessEmails');
const { withSessionRetry } = require('../utils/mongoSession');
const { ConflictError, NotFoundError, ValidationError } = require('../utils/errors');
const { collectibleAmount, minor, major } = require('./businessCommercePricing');
const { requestScope, transition, amountPaid, orderNumber, quoteReference } = require('./businessCommerceQuotes');

const provider = 'korapay';
const currency = 'NGN';
const chargeable = ['accepted', 'awaiting_payment', 'partially_paid'];
const collectableRequestStates = ['quotation_accepted', 'awaiting_payment', 'partially_paid'];
const claimId = reference => `${provider}:platform:${reference}`;

// Staff-side checkout link (WhatsApp-orders style): shares the customer's
// deterministic claim, so gateway webhooks and dashboard checkout all settle
// the same payment exactly once.
async function paymentLink(quote, actor, installment = 'balance') {
  const active = quote.business?.activeCharge?.reference;
  if (active) {
    const claim = await Claim.findById(claimId(active)).lean();
    if (claim?.state === 'allocated') {
      return { paid: true, reference: claim.reference, amount: claim.amount, currency };
    }
  }
  return initialize(quote, actor, installment);
}

async function reserveCharge(quote, actor, installment) {
  return withSessionRetry(async () => {
    const session = await mongoose.startSession();
    let charge;
  try {
    await session.withTransaction(async () => {
      const saved = await Quote.findOne({
        _id: quote._id, 'business.organization': quote.business.organization, 'business.status': { $in: chargeable },
      }).session(session).lean();
      if (!saved) throw new ConflictError('Accept this quotation before starting payment');
      const request = await BusinessRequest.findOne({
        ...requestScope(saved.business.request, saved.business.organization), acceptedQuote: saved._id,
        status: { $in: collectableRequestStates },
      }).session(session).lean();
      if (!request) throw new ConflictError('This request is no longer accepting payments');
      const paid = amountPaid(saved);
      const amount = collectibleAmount({ total: saved.total, depositAmount: saved.business.depositAmount }, paid, installment);
      const generation = saved.business.chargeGeneration || 0;
      const requestKey = `business-quotation:${saved._id}:${minor(paid)}:${installment}${generation ? `:${generation}` : ''}`;
      const reference = trust.checkoutReference(provider, { _id: saved.createdBy }, requestKey);
      const pending = saved.business.activeCharge;
      if (pending && pending.reference !== reference) {
        throw new ConflictError(`A ${pending.installment} payment link is already open. Complete or verify that payment first.`);
      }
      charge = { reference, amount, requestKey };
      if (pending) return;
      await Quote.updateOne({ _id: saved._id }, { $set: {
        'business.activeCharge': { reference, amount, installment },
        'business.status': paid > 0 ? 'partially_paid' : 'awaiting_payment',
      } }, { session });
      if (!paid) {
        await BusinessRequest.updateOne({ _id: request._id, revision: request.revision },
          transition('awaiting_payment', actor), { session });
      }
    });
    return charge;
  } finally {
    await session.endSession();
  }
  });
}

// Staff-confirmed out-of-band payment (bank transfer, cash, POS): records a
// receipt with the same shape as gateway evidence and drives the identical
// order/request/quote transitions as a settled KoraPay claim.
const recordChannels = ['bank_transfer', 'cash', 'pos', 'cheque'];

// The customer pays the outstanding balance straight from their funded DH
// Wallet — the path for orders above the gateway's per-transaction cap (the
// wallet is funded in smaller gateway-approved chunks first). checkoutDebit's
// debit is atomic and idempotent per requestKey, so a failed settlement
// retries the SAME wallet transaction. The wallet ledger is whole-naira: the
// debit rounds up and the receipt records the exact balance (sub-naira
// rounding ≤ ₦0.99 rides on the order).
async function payFromWallet(quote, actor) {
  if (!chargeable.includes(quote.business?.status)) {
    throw new ConflictError('Accept this quotation before starting payment');
  }
  const balance = minor(quote.total) - minor(amountPaid(quote));
  if (balance <= 0) throw new ConflictError('This quotation is already fully paid');
  const requestKey = `business-quote-wallet:${quote._id}:${balance}:${quote.business.chargeGeneration || 0}`;
  const debit = Math.ceil(balance / 100);
  const { transactionId } = await require('./checkoutDebit').pay('wallet', actor._id, debit, null, requestKey);
  const receipt = {
    amount: major(balance), currency,
    reference: transactionId, transactionId,
    channel: 'wallet', paidAt: new Date(),
  };
  const settled = await applyReceipt(quote, receipt, { actor });
  if (!settled.alreadyApplied) await notifyPayment(settled);
  return { paid: settled.paid, amount: major(balance), balance: settled.paid ? 0 : major(balance) };
}

// One settlement transaction shared by gateway claims, staff records and
// wallet payments: the order, request and quotation move together. Applying a
// receipt that is already recorded is a no-op success (idempotent retries).
async function applyReceipt(quote, receipt, { actor, note, auditAction } = {}) {
  let settled;
  await withSessionRetry(async () => {
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const current = await Quote.findOne({
          _id: quote._id, 'business.organization': quote.business.organization,
        }).session(session).lean();
        if (!current || !chargeable.includes(current.business.status)) {
          throw new ConflictError('This quotation is not open for a recorded payment');
        }
        if ((current.business.receipts || []).some(row => row.transactionId === receipt.transactionId)) {
          settled = { current, received: 0, paid: false, alreadyApplied: true };
          return;
        }
        const balance = minor(current.total) - minor(amountPaid(current));
        const received = minor(receipt.amount);
        if (!Number.isSafeInteger(received) || received <= 0 || received > balance) {
          throw new ValidationError(`The outstanding balance is ${major(balance)} NGN`);
        }
        const fullyPaid = received === balance;
        let order = current.business.order ? await Order.findOne({
          _id: current.business.order, businessQuote: current._id, businessOrganization: current.business.organization,
        }).session(session) : newOrder(current, receipt);
        if (!order || order.paymentStatus !== 'pending' || order.status !== 'pending') throw new ConflictError('Business order requires reconciliation');
        order.businessPaymentReceipts = [...(current.business.receipts || []), receipt];
        if (fullyPaid) order.set({
          paymentStatus: 'paid', status: 'confirmed', paidAt: receipt.paidAt, confirmedAt: new Date(),
          paymentDetails: receipt, paymentReference: receipt.reference,
        });
        order.$locals.deferAccounting = true;
        await order.save({ session });
        const request = await BusinessRequest.updateOne({
          ...requestScope(current.business.request, current.business.organization), acceptedQuote: current._id,
          status: { $in: collectableRequestStates },
        }, transition(fullyPaid ? 'payment_confirmed' : 'partially_paid', actor, note), { session });
        if (!request.modifiedCount) throw new ConflictError('Request is no longer accepting payments');
        // Staff confirmed the money arrived: any open checkout link is moot.
        await Quote.updateOne({ _id: current._id, 'business.organization': current.business.organization }, {
          $set: { 'business.order': order._id, 'business.status': fullyPaid ? 'paid' : 'partially_paid' },
          $unset: { 'business.activeCharge': 1 },
          $push: { 'business.receipts': receipt },
        }, { session });
        if (auditAction) {
          await AuditLog.create([{
            actorUserId: actor._id, actorRole: actor.role, action: auditAction, actionCategory: 'create',
            targetType: 'BusinessRequest', targetId: current.business.request,
            justification: note || 'Out-of-band payment confirmed by staff',
            changes: { after: { amount: major(received), channel: receipt.channel, reference: receipt.reference } },
          }], { session });
        }
        settled = { current, received, paid: fullyPaid, orderNumber: order.orderNumber };
      });
    } finally {
      await session.endSession();
    }
  });
  return settled;
}

async function recordPayment(quote, actor, input = {}) {
  const amount = minor(input.amount);
  if (!Number.isSafeInteger(amount) || amount <= 0 || major(amount) !== input.amount) {
    throw new ValidationError('Enter the amount received (up to two decimal places)');
  }
  const channel = input.channel == null || input.channel === ''
    ? 'bank_transfer'
    : normalizePaymentMethod(input.channel);
  if (!recordChannels.includes(channel)) throw new ValidationError('Choose how the payment was received');
  const given = typeof input.reference === 'string' ? input.reference.trim().slice(0, 120) : '';
  const note = typeof input.note === 'string' ? input.note.trim().slice(0, 500) : '';
  const receipt = {
    amount: major(amount), currency,
    reference: given || `manual-${randomUUID()}`,
    transactionId: given || `manual-${randomUUID()}`,
    channel, paidAt: new Date(),
  };
  const settled = await applyReceipt(quote, receipt, { actor, note, auditAction: 'business_payment_recorded' });
  if (!settled.alreadyApplied) await notifyPayment(settled);
  return { paid: settled.paid, receipt: settled.alreadyApplied ? undefined : receipt };
}

// The customer pays the outstanding balance straight from their funded DH
// Wallet — the path for orders above the gateway's per-transaction cap. The
// debit (checkoutDebit.pay) is atomic and idempotent per requestKey, so a
// failed settlement retries the SAME wallet transaction.
async function initialize(quote, actor, installment = 'balance') {
  if (typeof quote.customer.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(quote.customer.email)) {
    throw new ValidationError('The quotation requires a valid business email');
  }
  const charge = await reserveCharge(quote, actor, installment);
  const existing = await Claim.findById(claimId(charge.reference)).lean();
  if (existing && (existing.state === 'allocated' || !existing.expiresAt || existing.expiresAt <= new Date())) {
    throw new ConflictError('Verify the existing payment before starting another charge');
  }
  const callbackUrl = frontendUrl(`/business/requests/${quote.business.request}?organization=${quote.business.organization}&quote=${quote._id}&reference=${charge.reference}`);
  const result = await trust.initialize(provider, { _id: quote.createdBy }, charge.amount, currency, quote.customer.email,
    { customerName: quote.customer.fullName }, charge.requestKey, { quotationId: quote._id, callbackUrl });
  if (!result.authorizationUrl) throw new ConflictError('KoraPay did not return a checkout link');
  return { authorizationUrl: result.authorizationUrl, reference: charge.reference, amount: charge.amount, currency };
}

function newOrder(quote, receipt) {
  return new Order({
    orderNumber: orderNumber(quote._id), source: 'manual', originChannel: 'business',
    businessOrganization: quote.business.organization, businessRequest: quote.business.request, businessQuote: quote._id,
    businessInvoiceNumber: `${orderNumber(quote._id)}-INV`,
    placedBy: quote.business.respondedBy, ageVerifiedAtOrderTime: quote.business.ageVerified === true,
    subtotal: quote.subtotal, discountTotal: quote.business.discountTotal, shippingFee: quote.shippingFee,
    taxAmount: quote.business.taxAmount, packagingFee: quote.business.packagingFee,
    totalAmount: quote.total, currency, paymentMethod: normalizePaymentMethod(receipt.channel) || 'bank_transfer',
    shippingAddress: quote.customer,
    items: quote.lines.map(line => ({
      businessRequestItem: line.requestItem, product: line.productId,
      productName: line.substitution?.productName || line.productName,
      sizeName: line.substitution?.sizeName || line.sizeName, packaging: line.packaging, unit: line.unit,
      quantity: line.quantity, priceAtPurchase: line.unitPrice, itemSubtotal: major(minor(line.unitPrice) * line.quantity),
      discountAmount: line.discountAmount, taxAmount: line.taxAmount,
    })),
  });
}

async function settle(claim, quoteId = claim.quotation) {
  if (claim.provider !== provider || claim.account !== 'platform' || claim.quotation !== quoteId) {
    throw new NotFoundError('Quotation payment not found');
  }
  if (claim.state === 'allocated') return;
  const quote = await Quote.findOne({ _id: quoteId, 'business.activeCharge.reference': claim.reference }).lean();
  if (!quote || !chargeable.includes(quote.business.status) || minor(claim.amount) !== minor(quote.business.activeCharge.amount)) {
    throw new ConflictError('Payment no longer matches an open business quotation');
  }
  const { identity, receipt } = await trust.evidence({ method: provider, reference: claim.reference }, { _id: claim.user }, {
    quotationId: quoteId, totalAmount: claim.amount, currency,
  });
  let settled;
  await withSessionRetry(async () => {
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const current = await Quote.findOne({ _id: quoteId, 'business.organization': quote.business.organization }).session(session).lean();
        if (!current) throw new ConflictError('Payment quotation requires reconciliation');
        if ((current.business.receipts || []).some(row => row.reference === receipt.reference)) return;
        if (current.business.activeCharge?.reference !== receipt.reference || !chargeable.includes(current.business.status)) {
          throw new ConflictError('Payment requires reconciliation against the current quotation');
        }
        const received = minor(receipt.amount);
        const balance = minor(current.total) - minor(amountPaid(current));
        if (!Number.isSafeInteger(received) || received <= 0 || received > balance ||
            receipt.currency !== currency || received !== minor(current.business.activeCharge.amount) ||
            (current.business.receipts || []).some(row => row.transactionId === receipt.transactionId)) {
          throw new ConflictError('Payment evidence requires reconciliation');
        }
        const paid = received === balance;
        let order = current.business.order ? await Order.findOne({
          _id: current.business.order, businessQuote: current._id, businessOrganization: current.business.organization,
        }).session(session) : newOrder(current, receipt);
        if (!order || order.paymentStatus !== 'pending' || order.status !== 'pending') throw new ConflictError('Business order requires reconciliation');
        order.businessPaymentReceipts = [...(current.business.receipts || []), receipt];
        if (paid) order.set({
          paymentStatus: 'paid', status: 'confirmed', paidAt: receipt.paidAt, confirmedAt: new Date(),
          paymentDetails: receipt, paymentReference: receipt.reference,
        });
        order.$locals.deferAccounting = true;
        await order.save({ session });
        const allocated = await Claim.updateOne({
          _id: identity, quotation: current._id, order: null, state: { $in: ['ready', 'uncertain', 'initializing'] },
        }, { $set: { state: 'allocated', order: order._id, receipt }, $unset: { issue: 1 } }, { session });
        if (!allocated.modifiedCount) throw new ConflictError('Payment claim requires reconciliation');
        const request = await BusinessRequest.updateOne({
          ...requestScope(current.business.request, current.business.organization), acceptedQuote: current._id,
          status: { $in: collectableRequestStates },
        }, transition(paid ? 'payment_confirmed' : 'partially_paid'), { session });
        if (!request.modifiedCount) throw new ConflictError('Request is no longer accepting payments');
        await Quote.updateOne({ _id: current._id, 'business.activeCharge.reference': receipt.reference }, {
          $set: { 'business.order': order._id, 'business.status': paid ? 'paid' : 'partially_paid' },
          $unset: { 'business.activeCharge': 1 },
          $push: { 'business.receipts': receipt },
        }, { session });
        settled = { current, received, paid, orderNumber: order.orderNumber };
      });
    } finally {
      await session.endSession();
    }
  });
  await notifyPayment(settled);
}

// The buyer learns their order is confirmed the moment the gateway settles —
// including webhook-driven settlements where nobody is watching the page.
async function notifyPayment({ current, received, paid, orderNumber: invoiceOrder }) {
  const email = current?.customer?.email;
  if (!email) return;
  const link = frontendUrl(`/business/requests/${current.business.request}?organization=${current.business.organization}&quote=${current._id}`);
  const balance = major(minor(current.total) - minor(amountPaid(current)));
  try {
    const result = await require('./email.service').sendEmail({
      to: email,
      subject: paid ? `Payment confirmed — order ${invoiceOrder} is on the way` : 'Payment received — DrinksHarbour Business',
      text: `We received ${major(received)} NGN for quotation ${quoteReference(current._id)}.` +
        (paid ? ` Your business order ${invoiceOrder} is confirmed and moving to fulfilment. View your invoice: ${link}`
          : ` Your outstanding balance is ${balance} NGN. Continue at: ${link}`),
      html: paymentHtml({ amount: major(received), balance, paid, orderNumber: invoiceOrder, link }),
    });
    if (result?.success === false) console.error('Business payment email delivery failed', current._id);
  } catch {
    console.error('Business payment email delivery failed', current._id);
  }
}

async function verify(quote, reference) {
  if (typeof reference !== 'string' || !/^dhm-[a-f0-9]{46}$/.test(reference)) throw new ValidationError('Enter a valid KoraPay reference');
  const claim = await Claim.findById(claimId(reference)).lean();
  if (!claim) throw new NotFoundError('Quotation payment not found');
  return settle(claim, quote._id);
}

async function resetRejectedCharge(quote, actor) {
  const active = quote.business.activeCharge;
  if (!active?.reference) throw new ConflictError('No payment attempt is open');
  const filter = {
    _id: claimId(active.reference), quotation: quote._id, order: null, receipt: null, initialization: null,
    state: 'uncertain', issue: 'Gateway rejected initialization',
  };
  if (!await Claim.exists(filter)) throw new ConflictError('Reconcile the open payment before replacing it');
  const gateway = require('./payment.service');
  try {
    await gateway.verifyKorapayCharge(active.reference, { timeout: 8000 });
    throw new ConflictError('KoraPay has a record for this payment attempt');
  } catch (error) {
    if (error.code !== 'KORAPAY_CHARGE_NOT_FOUND') throw error;
  }

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const claim = await Claim.updateOne(filter, {
        $set: { state: 'needs_review', issue: 'Gateway confirmed no charge after rejecting initialization' },
      }, { session });
      if (!claim.modifiedCount) throw new ConflictError('Payment attempt changed before reconciliation');
      const update = await Quote.updateOne({
        _id: quote._id, 'business.organization': quote.business.organization, 'business.activeCharge.reference': active.reference,
      }, { $unset: { 'business.activeCharge': 1 }, $inc: { 'business.chargeGeneration': 1 } }, { session });
      if (!update.modifiedCount) throw new ConflictError('Quotation payment attempt changed before reconciliation');
      await AuditLog.create([{
        actorUserId: actor._id, actorRole: actor.role, action: 'business_rejected_charge_reset', actionCategory: 'update',
        targetType: 'BusinessRequest', targetId: quote.business.request,
        justification: 'KoraPay confirmed no charge after rejecting initialization',
        changes: { before: { reference: active.reference } },
      }], { session });
    });
  } finally {
    await session.endSession();
  }
}

async function invoice(quote) {
  const order = quote.business.order && await Order.findOne({
    _id: quote.business.order, businessQuote: quote._id, businessOrganization: quote.business.organization,
  }).select('orderNumber businessInvoiceNumber paidAt status paymentStatus').lean();
  if (!order) throw new NotFoundError('Invoice will be available once a payment has been verified');
  return { orderNumber: order.orderNumber, invoiceNumber: order.businessInvoiceNumber, paidAt: order.paidAt,
    orderStatus: order.status, paymentStatus: order.paymentStatus };
}

// Fulfilment steps the buyer should hear about the moment they happen.
const fulfilmentStages = ['procurement_in_progress', 'out_for_delivery', 'partially_delivered', 'delivered'];

async function notifyFulfilment(request, status) {
  if (!fulfilmentStages.includes(status) || !request.acceptedQuote) return;
  const account = await require('../models/BusinessAccount').findOne({
    _id: request.organization,
  }).select('email registeredName').lean();
  if (!account?.email) return;
  const order = orderNumber(request.acceptedQuote);
  const link = frontendUrl(`/business/requests/${request._id}?organization=${request.organization}&quote=${request.acceptedQuote}#request-progress`);
  try {
    const result = await require('./email.service').sendEmail({
      to: account.email,
      subject: status === 'delivered' ? `Delivered — order ${order}` : `Order ${order}: ${status.replaceAll('_', ' ')}`,
      text: `Your business order ${order} is ${status.replaceAll('_', ' ')}. Track it: ${link}`,
      html: fulfilmentHtml({ status, orderNumber: order, requestId: request._id, link }),
    });
    if (result?.success === false) console.error('Business fulfilment email delivery failed', request._id);
  } catch {
    console.error('Business fulfilment email delivery failed', request._id);
  }
}

const fulfillmentOrderStatus = {
  procurement_in_progress: { status: 'processing', timestamp: 'processingAt' },
  ready_for_dispatch: { status: 'processing' },
  out_for_delivery: { status: 'shipped', timestamp: 'shippedAt' },
  partially_delivered: { status: 'shipped' },
  delivered: { status: 'delivered', timestamp: 'deliveredAt' },
  completed: { status: 'delivered' },
};

async function syncFulfillmentOrder(request, nextStatus, session) {
  const next = fulfillmentOrderStatus[nextStatus];
  if (!next) return;
  if (!session?.inTransaction()) throw new Error('Business fulfilment requires a database transaction');
  if (!request.acceptedQuote) throw new ConflictError('Business request has no accepted quotation');
  const result = await Order.updateOne({
    businessQuote: request.acceptedQuote, businessOrganization: request.organization, businessRequest: request._id,
    paymentStatus: 'paid', status: { $nin: ['cancelled', 'refunded'] },
  }, { $set: { status: next.status, ...(next.timestamp && { [next.timestamp]: new Date() }) } }, { session });
  if (!result.matchedCount) throw new ConflictError('Verified business order not found');
}

module.exports = { initialize, settle, verify, invoice, resetRejectedCharge, syncFulfillmentOrder, paymentLink, notifyFulfilment, recordPayment, payFromWallet };
