'use strict';

const { AppError, ValidationError, ConflictError, NotFoundError } = require('../utils/errors');
const { publicMarketplaceUrl } = require('../utils/frontendUrl');
const quotes = require('./businessCommerceQuotes');
const { money, day, quotationDeliveredHtml, invoiceDeliveredHtml } = require('./businessEmails');

function quotationMessage(quote) {
  return `🍹 *DrinksHarbour Business*\n\nYour quotation is attached.\n\n` +
    `*Reference:* ${quotes.quoteReference(quote._id)}\n*Total:* ${money(quote.total)}\n*Valid until:* ${day(quote.business?.validUntil)}\n\n` +
    `Review prices and respond online:\n${requestLink(quote)}`;
}

function invoiceMessage(quote) {
  return `🧾 *DrinksHarbour Business*\n\nYour invoice is attached.\n\n` +
    `*Invoice:* ${quotes.orderNumber(quote._id)}-INV\n*Total:* ${money(quote.total)}\n\n` +
    `Sign in to review your payment record:\n${requestLink(quote)}`;
}

function quotationPdf(encoded) {
  if (typeof encoded !== 'string' || encoded.length > 3_000_000 ||
      encoded.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
    throw new ValidationError('Provide a quotation PDF under 2 MB');
  }
  const file = Buffer.from(encoded, 'base64');
  if (file.length > 2_000_000 || file.subarray(0, 5).toString() !== '%PDF-' ||
      !file.subarray(-128).includes('%%EOF')) {
    throw new ValidationError('Provide a valid quotation PDF under 2 MB');
  }
  return file;
}

// Shared transport for client-rendered business PDFs. `publish` runs after the
// channel and file checks so a bad payload never mutates the quote.
async function sendPdf(quote, { channel, pdf, noun, subject, filename, message, html, retryHint, publish }) {
  if (channel !== 'email' && channel !== 'whatsapp') throw new ValidationError('Choose email or WhatsApp');
  const file = quotationPdf(pdf);
  const whatsapp = channel === 'whatsapp' ? require('./whatsapp.service') : null;
  const recipient = whatsapp ? whatsapp.normalisePhone(quote.customer?.phone) : quote.customer?.email;
  if (!recipient || (whatsapp && !/^\d{8,15}$/.test(recipient))) {
    throw new ValidationError(`This ${noun} has no valid customer ${whatsapp ? 'phone number' : 'email address'}`);
  }
  if (whatsapp && !whatsapp.isWhatsAppReady()) throw new ConflictError('WhatsApp delivery is not configured');
  if (publish) await publish();
  let result;
  try {
    result = whatsapp
      ? await whatsapp.sendWhatsAppDocument(recipient, file, filename, message)
      : await require('./email.service').sendEmail({
        to: recipient, subject,
        // WhatsApp formatting (asterisks) is stripped for the email's plain part.
        text: message.replace(/\*/g, ''), html,
        attachments: [{ filename, content: file, contentType: 'application/pdf' }],
      });
  } catch {
    // The saved document remains available for retry.
  }
  if (!result?.success || !result.messageId || ['dev-mode', 'suppressed'].includes(result.messageId)) {
    throw new AppError(`${whatsapp ? 'WhatsApp' : 'Email'} did not send the ${noun}. ${retryHint}`, 502, true);
  }
  return { channel };
}

function requestLink(quote) {
  return publicMarketplaceUrl(`/business/requests/${quote.business.request}?` +
    new URLSearchParams({ organization: String(quote.business.organization), quote: quote._id }));
}

async function deliver(quote, actor, { channel, pdf } = {}) {
  return sendPdf(quote, {
    channel, pdf, noun: 'quotation', subject: 'Your DrinksHarbour Business quotation',
    filename: `quotation-${quote._id}.pdf`,
    message: quotationMessage(quote),
    html: quotationDeliveredHtml({ quote, link: requestLink(quote) }),
    retryHint: 'Retry delivery from quotation history.',
    publish: () => quotes.publishDraft(quote, actor),
  });
}

async function deliverInvoice(quote, actor, { channel, pdf } = {}) {
  if (!quote.business?.order) throw new NotFoundError('Invoice will be available once a payment has been verified');
  return sendPdf(quote, {
    channel, pdf, noun: 'invoice', subject: 'Your DrinksHarbour Business invoice',
    filename: `invoice-${quotes.orderNumber(quote._id)}.pdf`,
    message: invoiceMessage(quote),
    html: invoiceDeliveredHtml({ quote, invoiceNumber: `${quotes.orderNumber(quote._id)}-INV`, link: requestLink(quote) }),
    retryHint: 'Retry delivery from the quotation history.',
  });
}

module.exports = { deliver, deliverInvoice, quotationPdf };
