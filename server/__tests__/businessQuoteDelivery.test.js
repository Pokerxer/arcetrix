'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { quotationPdf } = require('../services/businessQuoteDelivery');

test('quotation delivery accepts a bounded PDF and rejects unrelated file data', () => {
  const pdf = Buffer.from('%PDF-1.7\nexample\n%%EOF');
  assert.deepEqual(quotationPdf(pdf.toString('base64')), pdf);
  assert.throws(() => quotationPdf(Buffer.from('hello').toString('base64')), /PDF/);
  assert.throws(() => quotationPdf('a'.repeat(3_000_001)), /PDF/);
});

test('delivery attaches the quotation to the saved email and can retry the same quote', async (t) => {
  const quotes = require('../services/businessCommerceQuotes');
  const mail = require('../services/email.service');
  const { deliver } = require('../services/businessQuoteDelivery');
  const quote = {
    _id: 'business-quote', customer: { email: 'buyer@example.com' },
    business: { request: 'request', organization: 'organization' },
  };
  const file = Buffer.from('%PDF-1.7\nquotation\n%%EOF');
  t.mock.method(quotes, 'publishDraft', async () => quote);
  let sends = 0;
  t.mock.method(mail, 'sendEmail', async (message) => {
    assert.equal(message.to, quote.customer.email);
    assert.deepEqual(message.attachments, [{ filename: 'quotation-business-quote.pdf', content: file, contentType: 'application/pdf' }]);
    assert.match(message.text, /\/business\/requests\/request\?organization=organization&quote=business-quote/);
    sends++;
    return { success: true, messageId: sends === 1 ? 'suppressed' : 'provider-id' };
  });
  const input = { channel: 'email', pdf: file.toString('base64'), to: 'ignored@example.com' };
  await assert.rejects(deliver(quote, {}, input), /Retry delivery/);
  assert.deepEqual(await deliver(quote, {}, input), { channel: 'email' });
  assert.equal(sends, 2);
});

test('WhatsApp delivery uses the saved phone and sends the selected PDF', async (t) => {
  const quotes = require('../services/businessCommerceQuotes');
  const whatsapp = require('../services/whatsapp.service');
  const { deliver } = require('../services/businessQuoteDelivery');
  const quote = {
    _id: 'business-quote', customer: { phone: '08012345678' },
    business: { request: 'request', organization: 'organization' },
  };
  const file = Buffer.from('%PDF-1.7\nquotation\n%%EOF');
  t.mock.method(whatsapp, 'isWhatsAppReady', () => true);
  t.mock.method(quotes, 'publishDraft', async () => quote);
  const send = t.mock.method(whatsapp, 'sendWhatsAppDocument', async () => ({ success: true, messageId: 'wamid.example' }));
  assert.deepEqual(await deliver(quote, {}, { channel: 'whatsapp', pdf: file.toString('base64') }), { channel: 'whatsapp' });
  assert.deepEqual(send.mock.calls[0].arguments.slice(0, 3), ['2348012345678', file, 'quotation-business-quote.pdf']);
});

test('invoice delivery requires a verified payment order and sends the invoice PDF', async (t) => {
  const quotes = require('../services/businessCommerceQuotes');
  const mail = require('../services/email.service');
  const whatsapp = require('../services/whatsapp.service');
  const { deliverInvoice } = require('../services/businessQuoteDelivery');
  const file = Buffer.from('%PDF-1.7\ninvoice\n%%EOF');
  const unpaid = { _id: 'business-quote', customer: { email: 'buyer@example.com' }, business: { request: 'request', organization: 'organization' } };
  await assert.rejects(deliverInvoice(unpaid, {}, { channel: 'email', pdf: file.toString('base64') }),
    /Invoice will be available once a payment has been verified/);

  const quote = { _id: 'business-quote', customer: { email: 'buyer@example.com' }, business: { request: 'request', organization: 'organization', order: 'order-1' } };
  let email;
  t.mock.method(mail, 'sendEmail', async (message) => {
    email = message;
    return { success: true, messageId: 'provider-id' };
  });
  assert.deepEqual(await deliverInvoice(quote, {}, { channel: 'email', pdf: file.toString('base64') }), { channel: 'email' });
  assert.equal(email.subject, 'Your DrinksHarbour Business invoice');
  assert.deepEqual(email.attachments, [{ filename: 'invoice-DHB-QUOTE.pdf', content: file, contentType: 'application/pdf' }]);
  assert.match(email.text, /\/business\/requests\/request\?organization=organization&quote=business-quote/);

  t.mock.method(whatsapp, 'isWhatsAppReady', () => true);
  const send = t.mock.method(whatsapp, 'sendWhatsAppDocument', async () => ({ success: true, messageId: 'wamid.example' }));
  const paid = { ...quote, customer: { phone: '08012345678' }, total: 322500, amountPaid: 322500, balance: 0 };
  assert.deepEqual(await deliverInvoice(paid, {}, { channel: 'whatsapp', pdf: file.toString('base64') }), { channel: 'whatsapp' });
  assert.deepEqual(send.mock.calls[0].arguments.slice(0, 3), ['2348012345678', file, 'invoice-DHB-QUOTE.pdf']);
  assert.match(send.mock.calls[0].arguments[3], /\*DrinksHarbour Business\*/);
  assert.match(send.mock.calls[0].arguments[3], /DHB-QUOTE-INV/);
});

test('quotation email delivery uses the branded business template', async (t) => {
  const quotes = require('../services/businessCommerceQuotes');
  const mail = require('../services/email.service');
  const { deliver } = require('../services/businessQuoteDelivery');
  const quote = {
    _id: 'business-quote', total: 490800, customer: { email: 'buyer@example.com' },
    business: { request: 'request', organization: 'organization', status: 'sent', validUntil: '2026-12-20T10:00:00.000Z', order: 'order-1' },
  };
  const file = Buffer.from('%PDF-1.7\nquotation\n%%EOF');
  t.mock.method(quotes, 'publishDraft', async () => quote);
  const send = t.mock.method(mail, 'sendEmail', async () => ({ success: true, messageId: 'provider-id' }));
  await deliver(quote, {}, { channel: 'email', pdf: file.toString('base64') });
  const email = send.mock.calls[0].arguments[0];
  assert.equal(email.subject, 'Your DrinksHarbour Business quotation');
  assert.match(email.text, /\/business\/requests\/request\?organization=organization&quote=business-quote/);
  assert.doesNotMatch(email.text, /\*/); // WhatsApp formatting stripped from the plain part
  assert.match(email.html, /Your Business Quotation/);
  assert.match(email.html, /₦490,800\.00/);
  assert.match(email.html, /Review and respond online/);
});

test('saving a Business draft keeps the current customer quote unchanged and performs no delivery', async (t) => {
  const mongoose = require('mongoose');
  const quotes = require('../services/businessCommerceQuotes');
  const Quote = require('../models/WhatsAppQuotation');
  const Request = require('../models/BusinessRequest');
  const Account = require('../models/BusinessAccount');
  const Sourcing = require('../models/businessSourcing');
  const Audit = require('../models/AuditLog');
  const mail = require('../services/email.service');
  const id = '507f1f77bcf86cd799439011';
  const item = { _id: id, quantity: 1, unit: 'bottle', name: 'Tonic' };
  const chain = result => ({ sort() { return this; }, select() { return this; }, session() { return this; }, lean: async () => result });
  t.mock.method(mongoose, 'startSession', async () => ({ withTransaction: async fn => fn(), endSession: async () => {} }));
  t.mock.method(Request, 'findOne', () => chain({ _id: id, organization: id, revision: 7, items: [item], status: 'under_review', currentQuote: 'business-old' }));
  t.mock.method(Account, 'findOne', () => chain({ _id: id, email: 'buyer@example.com', registeredName: 'Customer' }));
  t.mock.method(Sourcing, 'find', () => chain([{
    itemId: id, status: 'available', pricing: { allocatedQuantity: 1, landedCost: 100 },
    quotes: [{ allocatedQuantity: 1, verifiedAt: new Date() }],
  }]));
  t.mock.method(Quote, 'findOne', () => chain({ _id: 'business-old', business: { version: 4, status: 'sent' } }));
  const update = t.mock.method(Request, 'updateOne', async () => ({ modifiedCount: 1 }));
  const supersede = t.mock.method(Quote, 'updateOne', async () => assert.fail('A draft must preserve the issued quote'));
  t.mock.method(Quote, 'create', async ([document]) => [{ toObject: () => document }]);
  t.mock.method(Audit, 'create', async () => []);
  const send = t.mock.method(mail, 'sendEmail', async () => assert.fail('A draft must not send email'));

  const quote = await quotes.issue(id, { _id: id, role: 'admin' }, {
    validUntil: '2099-04-01T00:00:00.000Z',
    lines: [{ requestItem: id, quantity: 1, unitPrice: 1000 }],
  }, { draft: true });

  assert.deepEqual([quote.business.status, quote.business.version, quote.business.draftRevision], ['draft', 5, 8]);
  assert.deepEqual(update.mock.calls[0].arguments[1], { $inc: { revision: 1 } });
  assert.equal(supersede.mock.callCount(), 0);
  assert.equal(send.mock.callCount(), 0);
});

test('a blank delivery fee is priced by the delivery system before the quote is saved', async (t) => {
  const mongoose = require('mongoose');
  const quotes = require('../services/businessCommerceQuotes');
  const Quote = require('../models/WhatsAppQuotation');
  const Request = require('../models/BusinessRequest');
  const Account = require('../models/BusinessAccount');
  const Sourcing = require('../models/businessSourcing');
  const Audit = require('../models/AuditLog');
  const id = '507f1f77bcf86cd799439011';
  const item = { _id: id, quantity: 1, unit: 'bottle', name: 'Tonic' };
  const chain = result => ({ sort() { return this; }, select() { return this; }, session() { return this; }, lean: async () => result });
  t.mock.method(mongoose, 'startSession', async () => ({ withTransaction: async fn => fn(), endSession: async () => {} }));
  t.mock.method(Request, 'findOne', () => chain({ _id: id, organization: id, revision: 7, items: [item], status: 'under_review', currentQuote: 'business-old' }));
  t.mock.method(Account, 'findOne', () => chain({
    _id: id, email: 'buyer@example.com', registeredName: 'Customer',
    contactName: 'Buyer', state: 'FCT - Abuja', city: 'Wuse II',
  }));
  t.mock.method(Sourcing, 'find', () => chain([{
    itemId: id, status: 'available', pricing: { allocatedQuantity: 1, landedCost: 100 },
    quotes: [{ allocatedQuantity: 1, verifiedAt: new Date() }],
  }]));
  t.mock.method(Quote, 'findOne', () => chain({ _id: 'business-old', business: { version: 4, status: 'sent' } }));
  t.mock.method(Request, 'updateOne', async () => ({ modifiedCount: 1 }));
  t.mock.method(Quote, 'create', async ([document]) => [{ toObject: () => document }]);
  t.mock.method(Audit, 'create', async () => []);

  const quote = await quotes.issue(id, { _id: id, role: 'admin' }, {
    validUntil: '2099-04-01T00:00:00.000Z',
    shippingFee: null,
    lines: [{ requestItem: id, quantity: 1, unitPrice: 1000 }],
  }, { draft: true });

  assert.equal(quote.shippingFee, 2500); // Zone 1 — FCT (Local)
  assert.equal(quote.total, 3500);
  assert.equal(quote.lines[0].productName, 'Tonic');
});

test('publishing a draft is idempotent and rejects drafts based on stale sourcing', async (t) => {
  const mongoose = require('mongoose');
  const quotes = require('../services/businessCommerceQuotes');
  const Quote = require('../models/WhatsAppQuotation');
  const Request = require('../models/BusinessRequest');
  const Account = require('../models/BusinessAccount');
  const Sourcing = require('../models/businessSourcing');
  const Audit = require('../models/AuditLog');
  const id = '507f1f77bcf86cd799439011';
  const quoteId = 'business-abcdefgh';
  const request = { _id: id, organization: id, revision: 9, status: 'under_review', currentQuote: 'business-prior' };
  let current = {
    _id: quoteId,
    business: { request: id, organization: id, status: 'draft', draftRevision: 8, validUntil: new Date('2099-04-01') },
    lines: [{ requestItem: id, productName: 'Tonic', quantity: 1, unitPrice: 1000, discountAmount: 0 }],
  };
  const chain = result => ({ select() { return this; }, session() { return this; }, lean: async () => result });
  t.mock.method(mongoose, 'startSession', async () => ({ withTransaction: async fn => fn(), endSession: async () => {} }));
  t.mock.method(Request, 'findOne', () => chain(request));
  t.mock.method(Quote, 'findOne', () => chain(current));
  t.mock.method(Account, 'findOne', () => chain({ _id: id }));
  t.mock.method(Sourcing, 'find', () => chain([{
    itemId: id, status: 'available', pricing: { allocatedQuantity: 1, landedCost: 100 },
    quotes: [{ allocatedQuantity: 1, verifiedAt: new Date() }],
  }]));
  const update = t.mock.method(Request, 'updateOne', async (_query, change) => {
    request.currentQuote = change.$set.currentQuote;
    return { modifiedCount: 1 };
  });
  const supersede = t.mock.method(Quote, 'updateOne', async () => ({ modifiedCount: 1 }));
  t.mock.method(Quote, 'findOneAndUpdate', () => {
    current = { ...current, business: { ...current.business, status: 'sent' } };
    return chain(current);
  });
  t.mock.method(Audit, 'create', async () => []);

  const actor = { _id: id, role: 'admin' };
  await assert.rejects(quotes.publishDraft(current, actor), /sourcing changed/);
  assert.equal(update.mock.callCount(), 0);
  current.business.draftRevision = 9;
  assert.equal((await quotes.publishDraft(current, actor)).business.status, 'sent');
  assert.equal((await quotes.publishDraft(current, actor))._id, quoteId);
  assert.equal(update.mock.callCount(), 1);
  assert.equal(supersede.mock.callCount(), 1);
});
