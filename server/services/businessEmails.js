'use strict';

// Branded HTML bodies for the Business procurement flow, built on the shared
// DrinksHarbour email shell so they match every other house email.
const { emailShell } = require('./email.service');

const money = value => Number.isFinite(Number(value))
  ? `₦${Number(value).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  : '—';
/** Mirrors businessCommerceQuotes.quoteReference without importing it (cycle). */
const quoteReference = quoteId => `DHBQ-${String(quoteId).slice('business-'.length).replaceAll('-', '').toUpperCase()}`;
const day = value => value ? new Date(value).toLocaleDateString('en-NG', { dateStyle: 'medium', timeZone: 'Africa/Lagos' }) : '—';

function infoTable(rows) {
  return `<table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e7e0d5;border-radius:12px;overflow:hidden;margin:0 0 22px;">
    <tr><td colspan="2" style="background-color:#8f1d1d;padding:12px 18px;font-size:12px;font-weight:700;letter-spacing:0.8px;text-transform:uppercase;color:#ffffff;">Summary</td></tr>
    ${rows.map(([label, value]) => `<tr>
      <td style="padding:10px 18px;border-bottom:1px solid #f1ede6;font-size:13px;color:#6b7280;">${label}</td>
      <td style="padding:10px 18px;border-bottom:1px solid #f1ede6;font-size:13px;font-weight:600;color:#171310;text-align:right;">${value}</td>
    </tr>`).join('')}
  </table>`;
}

function cta(href, label) {
  return `<table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 8px;">
    <tr><td align="center" bgcolor="#8f1d1d" style="border-radius:10px;">
      <a href="${href}" style="display:inline-block;padding:13px 30px;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;letter-spacing:0.2px;">${label}</a>
    </td></tr>
  </table>`;
}

function shell(accentLabel, accentSubtitle, body, footerNote) {
  return emailShell({ accentColor: '#8f1d1d', accentLabel, accentSubtitle, body, footerNote });
}

const paragraph = text => `<p style="font-size:14px;color:#374151;line-height:1.65;margin:0 0 18px;">${text}</p>`;
const muted = text => `<p style="font-size:12px;color:#6b7280;line-height:1.6;margin:0;">${text}</p>`;

function quotationDeliveredHtml({ quote, link }) {
  return shell(
    '&#127867; Your Business Quotation',
    `${money(quote.total)} &bull; valid until ${day(quote.business?.validUntil)}`,
    `${paragraph('Thank you for choosing DrinksHarbour Business. Your quotation is attached to this email as a PDF — every line shows the agreed price, discount and tax.')}` +
    infoTable([['Quotation reference', quoteReference(quote._id)], ['Total', money(quote.total)], ['Valid until', day(quote.business?.validUntil)]]) +
    cta(link, 'Review and respond online') +
    muted('Sign in with your business account to accept, request a revision or decline — then pay securely through KoraPay.'),
    'Prices include the delivery and packaging terms quoted by the DrinksHarbour team.',
  );
}

function quotationReadyHtml({ quote, link }) {
  return shell(
    '&#127867; Your Business Quotation',
    `${money(quote.total)} &bull; valid until ${day(quote.business?.validUntil)}`,
    `${paragraph('A DrinksHarbour quotation is ready for your review. Sign in to see the full document — every line shows the agreed price, discount and tax.')}` +
    infoTable([['Quotation reference', quoteReference(quote._id)], ['Total', money(quote.total)], ['Valid until', day(quote.business?.validUntil)]]) +
    cta(link, 'Review and respond online') +
    muted('Quotations are held to the validity date shown above. Accept promptly to secure stock.'),
  );
}

function invoiceDeliveredHtml({ quote, invoiceNumber, link }) {
  return shell(
    '&#129534; Your Business Invoice',
    `${invoiceNumber} &bull; ${money(quote.total)}`,
    `${paragraph('Your invoice is attached to this email as a PDF. It reflects the verified payments recorded against your business order.')}` +
    infoTable([['Invoice number', invoiceNumber], ['Order', quote.business?.order ? 'Confirmed' : '—'], ['Total', money(quote.total)], ['Amount paid', money(quote.amountPaid ?? 0)], ['Balance', money(quote.balance ?? 0)]]) +
    cta(link, 'View your payment record'),
    'Payment receipts and the linked order live on your business dashboard.',
  );
}

function paymentHtml({ amount, balance, paid, orderNumber, link }) {
  return paid
    ? shell(
      '&#9989; Payment Confirmed',
      `${orderNumber} &bull; ${money(amount)}`,
      `${paragraph(`We received <strong>${money(amount)}</strong> for your business quotation. Your order <strong>${orderNumber}</strong> is confirmed and moving to fulfilment — you will hear from us at every delivery step.`)}` +
      infoTable([['Amount received', money(amount)], ['Order number', orderNumber], ['Status', 'Confirmed']]) +
      cta(link, 'View your invoice'),
      'Thank you for your business — premium drinks, delivered.',
    )
    : shell(
      '&#128181; Payment Received',
      `${money(amount)} received &bull; ${money(balance)} outstanding`,
      `${paragraph(`We received <strong>${money(amount)}</strong> towards your business quotation. Your outstanding balance is <strong>${money(balance)}</strong> — pay the balance online to confirm your order.`)}` +
      infoTable([['Amount received', money(amount)], ['Outstanding balance', money(balance)]]) +
      cta(link, 'Pay the balance online'),
      'Approved deposits are credited against your quotation total.',
    );
}

function decisionHtml({ who, decision, reason, requestId, link }) {  const heading = decision === 'accepted'
    ? '&#9989; Quotation Accepted'
    : decision === 'declined' ? '&#9898; Quotation Declined' : '&#9997;&#65039; Revision Requested';
  return shell(
    heading,
    `${who} &bull; quotation decision`,
    `${paragraph(`<strong>${who}</strong> ${decision} quotation for request <strong>${requestId}</strong>.`)}` +
    (reason ? infoTable([['Customer note', reason]]) : '') +
    cta(link, 'Open the request'),
    'Accepted quotations are payable from the customer dashboard — watch the payments queue.',
  );
}

const fulfilmentHeadings = {
  procurement_in_progress: ['&#128230; Your Order Is in Preparation', 'Being prepared'],
  out_for_delivery: ['&#128666; Out for Delivery', 'On the way to you'],
  partially_delivered: ['&#128230; Part of Your Delivery Arrived', 'Partial delivery'],
  delivered: ['&#9989; Delivered — Thank You', 'Delivery complete'],
};

function fulfilmentHtml({ status, orderNumber: order, requestId, link }) {
  const [label, subtitle] = fulfilmentHeadings[status] ?? [];
  if (!label) return undefined;
  const lines = {
    procurement_in_progress: 'Your business order is being prepared. We will notify you the moment it leaves for delivery.',
    out_for_delivery: 'Your business order is on the way. Please make someone available to receive it.',
    partially_delivered: 'Part of your delivery has arrived. The remaining lines follow shortly — the timeline below tracks every step.',
    delivered: 'Your business order has been delivered. Thank you for choosing DrinksHarbour Business.',
  }[status];
  return shell(
    label, `${order} &bull; ${subtitle}`,
    `${paragraph(lines)}` +
    infoTable([['Order number', order], ['Request', requestId], ['Status', subtitle]]) +
    cta(link, 'Track your order'),
    'Track every step of this order from your business dashboard.',
  );
}

module.exports = {
  money, day, quotationDeliveredHtml, quotationReadyHtml, invoiceDeliveredHtml, paymentHtml, decisionHtml, fulfilmentHtml,
};
