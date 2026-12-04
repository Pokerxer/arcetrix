'use strict';

const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');
const Quote = require('../models/WhatsAppQuotation');
const BusinessRequest = require('../models/BusinessRequest');
const BusinessAccount = require('../models/BusinessAccount');
const Sourcing = require('../models/businessSourcing');
const AuditLog = require('../models/AuditLog');
const { normalizeUrl, publicMarketplaceUrl } = require('../utils/frontendUrl');
const { ConflictError, NotFoundError, ValidationError } = require('../utils/errors');
const { requestedPack } = require('./businessSourcingRecommendation');
const { calculateQuote, checkSourcing, deliveryRate, major, minor, text } = require('./businessCommercePricing');
const { quotationReadyHtml, decisionHtml } = require('./businessEmails');
const { withSessionRetry } = require('../utils/mongoSession');

const quoteIdPattern = /^business-[a-f0-9-]{36}$/;
const issuable = [
  'submitted', 'under_review', 'sourcing_in_progress', 'awaiting_supplier_quotations',
  'quotation_being_prepared', 'quotation_sent', 'customer_reviewing', 'revision_requested', 'quotation_rejected',
];

function requestScope(requestId, organization) {
  if (!mongoose.isObjectIdOrHexString(requestId)) throw new NotFoundError('Request not found');
  return { _id: requestId, ...(organization && { organization }) };
}

function quoteScope(requestId, organization) {
  requestScope(requestId, organization);
  return { 'business.request': requestId, ...(organization && { 'business.organization': organization }) };
}

async function loadQuote(requestId, organization, quoteId) {
  if (!quoteIdPattern.test(quoteId)) throw new NotFoundError('Quotation not found');
  const quote = await Quote.findOne({ _id: quoteId, ...quoteScope(requestId, organization),
    ...(organization && { 'business.status': { $ne: 'draft' } }) }).lean();
  if (!quote) throw new NotFoundError('Quotation not found');
  return quote;
}

function amountPaid(quote) {
  return major((quote.business.receipts || []).reduce((sum, receipt) => sum + minor(receipt.amount), 0));
}

function view(quote, { admin = false } = {}) {
  const business = quote.business;
  const paid = amountPaid(quote);
  return {
    _id: quote._id, reference: quoteReference(quote._id), createdAt: quote.createdAt, organization: business.organization,
    request: business.request, version: business.version,
    status: business.status === 'sent' && new Date(business.validUntil) <= new Date() ? 'expired' : business.status,
    lines: quote.lines.map(line => ({
      requestItem: line.requestItem, productName: line.productName, requestedName: line.requestedName, brand: line.brand,
      sizeName: line.sizeName, quantity: line.quantity, unit: line.unit, packaging: line.packaging,
      unitPrice: line.unitPrice, discountAmount: line.discountAmount, taxAmount: line.taxAmount, substitution: line.substitution,
    })),
    customer: { ...quote.customer, registeredName: business.registeredName },
    currency: 'NGN', subtotal: quote.subtotal, shippingFee: quote.shippingFee, total: quote.total,
    discountTotal: business.discountTotal, taxAmount: business.taxAmount, packagingFee: business.packagingFee,
    validUntil: business.validUntil, estimatedDeliveryDate: business.estimatedDeliveryDate,
    paymentTerms: business.paymentTerms, terms: business.terms, depositAmount: business.depositAmount,
    responseReason: business.responseReason, respondedAt: business.respondedAt,
    amountPaid: paid, balance: major(minor(quote.total) - minor(paid)),
    order: business.order && { _id: business.order, orderNumber: orderNumber(quote._id) },
    receipts: (business.receipts || []).map(({ reference, amount, currency, paidAt }) => ({ reference, amount, currency, paidAt })),
    paymentReference: business.activeCharge?.reference,
    ...(admin && { pricingOverrideReason: business.pricingOverrideReason }),
  };
}

function orderNumber(quoteId) {
  return `DHB-${quoteId.slice('business-'.length).replaceAll('-', '').toUpperCase()}`;
}

/** Human display reference for a quotation — the internal id never prints. */
function quoteReference(quoteId) {
  const id = String(quoteId ?? '');
  if (!id) return '';
  const tail = (id.startsWith('business-') ? id.slice('business-'.length) : id).replaceAll('-', '');
  return `DHBQ-${tail.toUpperCase()}`;
}

function transition(status, actor, note, set = {}) {
  return {
    $set: { status, ...set },
    $inc: { revision: 1 },
    $push: { statusHistory: { status, actor: actor?._id, at: new Date(), note } },
  };
}

const quotationAccountStates = ['approved', 'walk_in'];

async function issue(requestId, actor, body, { draft = false } = {}) {
  return withSessionRetry(async () => {
  const session = await mongoose.startSession();
  let issued;
  try {
    await session.withTransaction(async () => {
      const request = await BusinessRequest.findOne(requestScope(requestId)).session(session).lean();
      if (!request) throw new NotFoundError('Request not found');
      if (request.acceptedQuote || !issuable.includes(request.status)) throw new ConflictError('Request cannot receive a new quotation');
      const account = await BusinessAccount.findOne({ _id: request.organization, status: { $in: quotationAccountStates } }).session(session).lean();
      if (!account) throw new ConflictError('Approve the business account before issuing a quotation');
      // Walk-in requests substitute freely: staff authored the lines and match
      // them to catalogue products during sourcing.
      const walkIn = account.status === 'walk_in';
      const effectiveRequest = walkIn
        ? { ...request, items: request.items.map(item => ({ ...item, allowAlternatives: true })) }
        : request;
      // A blank delivery fee prices the quote with the delivery system's zone
      // rate for the business location at the quoted subtotal.
      const quoteBody = { ...body };
      if (quoteBody.shippingFee == null || quoteBody.shippingFee === '') {
        const { subtotal } = calculateQuote(effectiveRequest, { ...quoteBody, shippingFee: 0 });
        quoteBody.shippingFee = deliveryRate(account.state, account.city, subtotal);
      }
      const { lines, subtotal, total, shippingFee, ...terms } = calculateQuote(effectiveRequest, quoteBody);
      const sourcing = await Sourcing.find({ organization: request.organization, request: request._id }).session(session).lean();
      const pricingOverrideReason = text(body.pricingOverrideReason, 500);
      checkSourcing(lines, sourcing, pricingOverrideReason, actor.role);
      const packOverrides = new Map(sourcing.map(row => [String(row.itemId), row.packSizeOverride]));
      for (const line of lines) {
        const packSize = packOverrides.get(String(line.requestItem));
        if (packSize && requestedPack(line)) line.packaging = `${packSize} per ${line.unit.trim().replace(/s$/i, '')}`;
      }
      const quotedItems = new Set(lines.map(line => String(line.requestItem)));
      const sourcingSnapshot = sourcing.filter(row => quotedItems.has(String(row.itemId))).map(row => ({
        itemId: row.itemId, updatedAt: row.updatedAt, landedCost: row.pricing.landedCost,
        allocations: row.quotes.filter(offer => offer.allocatedQuantity > 0),
      }));

      const quoteId = `business-${randomUUID()}`;
      const prior = request.currentQuote && await Quote.findOne({
        _id: request.currentQuote, ...quoteScope(requestId, request.organization),
      }).session(session).lean();
      const customer = {
        fullName: account.contactName, email: account.email, phone: account.phone,
        addressLine1: request.deliveryAddress || account.address, city: account.city, state: account.state, country: 'Nigeria',
      };
      const version = await Quote.findOne(quoteScope(requestId, request.organization))
        .sort({ 'business.version': -1 }).select('business.version').session(session).lean();
      const newVersion = (version?.business.version ?? 0) + 1;
      const result = await BusinessRequest.updateOne({
        _id: request._id, revision: request.revision, acceptedQuote: null,
      }, draft ? { $inc: { revision: 1 } } : transition('quotation_sent', actor, undefined, { currentQuote: quoteId }), { session });
      if (!result.modifiedCount) throw new ConflictError('The request changed. Reload before issuing a quotation.');
      if (!draft && prior?.business.status === 'sent') {
        await Quote.updateOne({ _id: prior._id }, { $set: { 'business.status': 'superseded' } }, { session });
      }
      const [quote] = await Quote.create([{
        _id: quoteId, createdBy: actor._id, createdAt: new Date(), customer, lines, subtotal, shippingFee, total,
        business: { ...terms, organization: account._id, request: request._id, registeredName: account.registeredName,
          version: newVersion, status: draft ? 'draft' : 'sent',
          ...(draft && { draftRevision: request.revision + 1 }), pricingOverrideReason, sourcing: sourcingSnapshot },
      }], { session });
      await AuditLog.create([{
        actorUserId: actor._id, actorRole: actor.role, action: draft ? 'business_quotation_draft_saved' : 'business_quotation_issued', actionCategory: 'create',
        targetId: request._id, targetType: 'BusinessRequest', justification: pricingOverrideReason || undefined,
        changes: { after: { quotation: quoteId, total } },
      }], { session });
      issued = quote.toObject();
    });
    if (!draft && issued.customer.email) {
      const link = publicMarketplaceUrl(`/business/requests/${issued.business.request}?organization=${issued.business.organization}&quote=${issued._id}`);
      try {
        const result = await require('./email.service').sendEmail({
          to: issued.customer.email, subject: 'Your DrinksHarbour Business quotation is ready',
          text: `Sign in to review your quotation, prices and delivery terms. ${link}`,
          html: quotationReadyHtml({ quote: issued, link }),
        });
        if (result?.success === false) console.error('Business quotation email delivery failed', issued._id);
      } catch {
        console.error('Business quotation email delivery failed', issued._id);
      }
    }
    return issued;
  } finally {
    await session.endSession();
  }
  });
}

async function publishDraft(quote, actor) {
  return withSessionRetry(async () => {
  const session = await mongoose.startSession();
  const scope = quoteScope(quote.business.request, quote.business.organization);
  let published;
  try {
    await session.withTransaction(async () => {
      const request = await BusinessRequest.findOne(requestScope(quote.business.request, quote.business.organization))
        .session(session).lean();
      const current = await Quote.findOne({ _id: quote._id, ...scope }).session(session).lean();
      const now = new Date();
      if (!request || !current || !(current.business.validUntil > now)) {
        throw new ConflictError('This quotation is unavailable or has expired');
      }
      if (current.business.status === 'sent' && String(request.currentQuote) === current._id) {
        published = current;
        return;
      }
      if (current.business.status !== 'draft' || request.acceptedQuote || !issuable.includes(request.status) ||
          current.business.draftRevision !== request.revision) {
        throw new ConflictError('The request or sourcing changed. Save a fresh quotation draft before sending.');
      }
      const account = await BusinessAccount.findOne({ _id: request.organization, status: { $in: quotationAccountStates } }).select('_id').session(session).lean();
      if (!account) throw new ConflictError('Approve the business account before sending a quotation');
      const sourcing = await Sourcing.find({ organization: request.organization, request: request._id }).session(session).lean();
      checkSourcing(current.lines, sourcing, current.business.pricingOverrideReason, actor.role);
      const updated = await BusinessRequest.updateOne({ _id: request._id, revision: request.revision },
        transition('quotation_sent', actor, undefined, { currentQuote: current._id }), { session });
      if (!updated.modifiedCount) throw new ConflictError('The request changed. Save a fresh quotation draft before sending.');
      if (request.currentQuote) {
        await Quote.updateOne({ _id: request.currentQuote, ...scope, 'business.status': 'sent' },
          { $set: { 'business.status': 'superseded' } }, { session });
      }
      published = await Quote.findOneAndUpdate({ _id: current._id, ...scope, 'business.status': 'draft' },
        { $set: { 'business.status': 'sent' }, $unset: { 'business.draftRevision': 1 } }, { session, new: true }).lean();
      if (!published) throw new ConflictError('The quotation changed. Refresh and try again.');
      await AuditLog.create([{
        actorUserId: actor._id, actorRole: actor.role, action: 'business_quotation_issued', actionCategory: 'update',
        targetId: request._id, targetType: 'BusinessRequest', changes: { after: { quotation: current._id } },
      }], { session });
    });
    return published;
  } finally {
    await session.endSession();
  }
  });
}

async function respond(quote, actor, { action, reason, acceptSubstitutions, ageVerified } = {}) {
  return withSessionRetry(async () => {
  const outcomes = {
    accept: ['accepted', 'quotation_accepted'], reject: ['rejected', 'quotation_rejected'],
    revise: ['revision_requested', 'revision_requested'],
  };
  if (!Object.hasOwn(outcomes, action)) throw new ValidationError('Choose accept, reject, or revise');
  const [quoteStatus, requestStatus] = outcomes[action];
  const accepted = action === 'accept';
  if (accepted && ageVerified !== true) throw new ValidationError('Confirm that you are old enough to purchase alcoholic beverages');
  if (accepted && quote.lines.some(line => line.substitution) && acceptSubstitutions !== true) {
    throw new ValidationError('Confirm your approval of the quoted substitutions');
  }
  reason = text(reason, 1000);
  if (action === 'revise' && !reason) throw new ValidationError('Describe your requested revision');
  const session = await mongoose.startSession();
  let saved;
  try {
    await session.withTransaction(async () => {
      const now = new Date();
      saved = await Quote.findOneAndUpdate({
        _id: quote._id, ...quoteScope(quote.business.request, quote.business.organization),
        'business.status': 'sent', 'business.validUntil': { $gt: now },
      }, { $set: {
        'business.status': quoteStatus, 'business.respondedBy': actor._id, 'business.respondedAt': now,
        'business.responseReason': reason, 'business.ageVerified': accepted && ageVerified,
        ...(accepted && { paymentLocked: true }),
      } }, { session, new: true }).lean();
      if (!saved) throw new ConflictError('This quotation has expired or already received a response');
      const result = await BusinessRequest.updateOne({
        ...requestScope(quote.business.request, quote.business.organization), currentQuote: quote._id,
        acceptedQuote: null, status: { $in: ['quotation_sent', 'customer_reviewing'] },
      }, transition(requestStatus, actor, reason, accepted ? { acceptedQuote: quote._id } : {}), { session });
      if (!result.modifiedCount) throw new ConflictError('A newer quotation is available for this request');
    });
  } finally {
    await session.endSession();
  }
  // Platform staff accepting on a customer's behalf (walk-in / phone order)
  // already IS the decision — no self-referential notice to the team.
  if (!['super_admin', 'admin'].includes(actor?.role)) await notifyDecision(saved);
  return saved;
  });
}
// The platform team fulfils the accepted quote and must hear about decisions
// the moment they happen — accept means "expect payment", decline/revision
// mean "prepare a new version".
const decisionWords = { accepted: 'accepted', rejected: 'declined', revision_requested: 'requested a revision to' };

async function notifyDecision(saved) {
  const decision = decisionWords[saved.business.status];
  if (!decision) return;
  const who = saved.business.registeredName || 'A business customer';
  const adminBase = normalizeUrl(process.env.ADMIN_URL);
  const link = adminBase ? `${adminBase}/business-operations/requests/${saved.business.request}` : undefined;
  try {
    const result = await require('./email.service').sendEmail({
      to: process.env.BUSINESS_OPERATIONS_EMAIL || 'support@drinksharbour.com',
      subject: `${who} ${decision} quotation ${quoteReference(saved._id)}`,
      text: `${who} ${decision} quotation ${quoteReference(saved._id)} (${saved.business.request}).` +
        `${saved.business.responseReason ? ` Their note: "${saved.business.responseReason}"` : ''}` +
        (link ? ` Review it: ${link}` : ''),
      html: decisionHtml({
        who, decision, reason: saved.business.responseReason,
        requestId: saved.business.request, link,
      }),
    });
    if (result?.success === false) console.error('Business decision email delivery failed', saved._id);
  } catch {
    console.error('Business decision email delivery failed', saved._id);
  }
}

module.exports = { issue, publishDraft, respond, loadQuote, quoteScope, requestScope, transition, view, amountPaid, orderNumber, quoteReference };
