'use strict';
// Customer emails for Inspect & Pay at Pickup, built on the shared house shell
// (services/email.service.js emailShell), the same way services/businessEmails.js does.
//
// Pure builders: data in → { subject, html, text } out. No DB, no sending.
// Rules (RESUME-inspect-pay-pickup.md, C4-03/C4-06):
//   - NEVER put the pickup code, backup code or QR in an email. The customer
//     opens my-account/pickup/<id> (signed in) to see the code.
//   - Greet with the first name only.
//   - Every customer/cashier-entered string is HTML-escaped.
const { emailShell } = require('../email.service');
const { frontendBaseUrl } = require('../../utils/frontendUrl');

const BRAND = '#8f1d1d';

const esc = (value) => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const naira = (minor) => (Number.isFinite(Number(minor))
  ? `₦${(Number(minor) / 100).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  : '—');

const when = (value) => (value
  ? new Date(value).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Lagos' })
  : '—');

const windowText = (w) => (w?.start && w?.end ? `${when(w.start)} – ${when(w.end)}` : '—');

const addressText = (a) => (a
  ? [a.line1, a.line2, a.landmark ? `near ${a.landmark}` : '', a.city, a.state].filter(Boolean).join(', ')
  : '');

const DECLINE_LABELS = {
  out_of_stock: 'The item is out of stock at this branch.',
  damaged_stock: 'The stock at this branch is damaged.',
  price_differs: 'The shelf price at this branch has changed.',
  shop_closing: 'The branch is closing and cannot hold your order.',
  other: 'The branch could not fulfil this order.',
};

const reservationLink = (reservationId) => `${frontendBaseUrl()}/my-account/pickup/${encodeURIComponent(String(reservationId))}`;

function infoTable(rows) {
  return `<table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e7e0d5;border-radius:12px;overflow:hidden;margin:0 0 22px;">
    <tr><td colspan="2" style="background-color:${BRAND};padding:12px 18px;font-size:12px;font-weight:700;letter-spacing:0.8px;text-transform:uppercase;color:#ffffff;">Pickup order</td></tr>
    ${rows.map(([label, value]) => `<tr>
      <td style="padding:10px 18px;border-bottom:1px solid #f1ede6;font-size:13px;color:#6b7280;vertical-align:top;">${label}</td>
      <td style="padding:10px 18px;border-bottom:1px solid #f1ede6;font-size:13px;font-weight:600;color:#171310;text-align:right;">${value}</td>
    </tr>`).join('')}
  </table>`;
}

const cta = (href, label) => `<table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px;">
    <tr><td align="center" bgcolor="${BRAND}" style="border-radius:10px;">
      <a href="${esc(href)}" style="display:inline-block;padding:13px 30px;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;">${label}</a>
    </td></tr>
  </table>`;

const paragraph = (html) => `<p style="font-size:14px;color:#374151;line-height:1.65;margin:0 0 18px;">${html}</p>`;
const greeting = (firstName) => `<p style="font-size:16px;color:#374151;margin:0 0 16px;">Hello <strong>${esc(firstName) || 'there'}</strong>,</p>`;

function build({ label, subtitle, firstName, intro, rows, link, linkLabel, after = '', textLines }) {
  const html = emailShell({
    accentColor: BRAND,
    accentLabel: esc(label),
    accentSubtitle: esc(subtitle),
    body: `${greeting(firstName)}${paragraph(intro)}${infoTable(rows)}${link ? cta(link, esc(linkLabel)) : ''}${after}`,
    footerNote: 'Need help? Email support@drinksharbour.com',
  });
  const text = [`Hello ${firstName || 'there'},`, '', ...textLines, ...(link ? ['', `${linkLabel}: ${link}`] : [])].join('\n');
  return { html, text };
}

/**
 * ctx = { reservationId, number, firstName, tenantName, branchName, address, pickupWindow,
 *         totalMinor, declineReason, declineNote, saleNumber, paymentReference }
 */
const builders = {
  confirmed(ctx) {
    const branch = [ctx.tenantName, ctx.branchName].filter(Boolean).join(' — ');
    const address = addressText(ctx.address);
    const link = reservationLink(ctx.reservationId);
    const { html, text } = build({
      label: 'Your pickup order is confirmed',
      subtitle: `Order ${ctx.number}`,
      firstName: ctx.firstName,
      intro: `${esc(branch) || 'The branch'} has confirmed your order and is holding it for you. You pay at the counter after you inspect it.`,
      rows: [
        ['Order', esc(ctx.number)],
        ['Branch', esc(branch) || '—'],
        ['Address', esc(address) || '—'],
        ['Pickup window', esc(windowText(ctx.pickupWindow))],
        ['Total to pay at pickup', esc(naira(ctx.totalMinor))],
      ],
      link,
      linkLabel: 'View your pickup code',
      after: paragraph('Your pickup code is shown only in your DrinksHarbour account. Sign in and show it at the counter. We never send the code by email.'),
      textLines: [
        `${branch || 'The branch'} has confirmed pickup order ${ctx.number}.`,
        `Address: ${address || '—'}`,
        `Pickup window: ${windowText(ctx.pickupWindow)}`,
        `Total to pay at pickup: ${naira(ctx.totalMinor)}`,
        'Your pickup code is shown only in your DrinksHarbour account. We never send the code by email.',
      ],
    });
    return { subject: `Pickup order ${ctx.number} confirmed`, html, text };
  },

  declined(ctx) {
    const reason = DECLINE_LABELS[ctx.declineReason] || DECLINE_LABELS.other;
    const note = ctx.declineNote ? String(ctx.declineNote) : '';
    const link = reservationLink(ctx.reservationId);
    const { html, text } = build({
      label: 'Your pickup order was declined',
      subtitle: `Order ${ctx.number}`,
      firstName: ctx.firstName,
      intro: `${esc(ctx.branchName || ctx.tenantName) || 'The branch'} could not confirm your pickup order. You have not been charged.`,
      rows: [
        ['Order', esc(ctx.number)],
        ['Reason', esc(reason)],
        ...(note ? [['Note from the branch', esc(note)]] : []),
      ],
      link,
      linkLabel: 'View your order',
      textLines: [
        `Pickup order ${ctx.number} was declined. You have not been charged.`,
        `Reason: ${reason}`,
        ...(note ? [`Note from the branch: ${note}`] : []),
      ],
    });
    return { subject: `Pickup order ${ctx.number} declined`, html, text };
  },

  expired(ctx) {
    const link = reservationLink(ctx.reservationId);
    const { html, text } = build({
      label: 'Your pickup order has expired',
      subtitle: `Order ${ctx.number}`,
      firstName: ctx.firstName,
      intro: 'Your pickup order expired before it was paid for, so the branch has released it. You have not been charged.',
      rows: [['Order', esc(ctx.number)], ['Branch', esc(ctx.branchName || ctx.tenantName) || '—']],
      link,
      linkLabel: 'View your order',
      textLines: [`Pickup order ${ctx.number} expired before payment and was released. You have not been charged.`],
    });
    return { subject: `Pickup order ${ctx.number} expired`, html, text };
  },

  paid(ctx) {
    const branch = [ctx.tenantName, ctx.branchName].filter(Boolean).join(' — ');
    const link = reservationLink(ctx.reservationId);
    const { html, text } = build({
      label: 'Payment received',
      subtitle: `Receipt for order ${ctx.number}`,
      firstName: ctx.firstName,
      intro: 'We have verified your payment. Here is your receipt.',
      rows: [
        ['Order', esc(ctx.number)],
        ...(ctx.saleNumber ? [['Receipt number', esc(ctx.saleNumber)]] : []),
        ...(ctx.paymentReference ? [['Payment reference', esc(ctx.paymentReference)]] : []),
        ['Branch', esc(branch) || '—'],
        ['Total paid', esc(naira(ctx.totalMinor))],
      ],
      link,
      linkLabel: 'View your order',
      textLines: [
        `Payment received for pickup order ${ctx.number}.`,
        ...(ctx.saleNumber ? [`Receipt number: ${ctx.saleNumber}`] : []),
        ...(ctx.paymentReference ? [`Payment reference: ${ctx.paymentReference}`] : []),
        `Branch: ${branch || '—'}`,
        `Total paid: ${naira(ctx.totalMinor)}`,
      ],
    });
    return { subject: `Receipt for pickup order ${ctx.number}`, html, text };
  },

  refund_pending(ctx) {
    const link = reservationLink(ctx.reservationId);
    const { html, text } = build({
      label: 'Your refund is being processed',
      subtitle: `Order ${ctx.number}`,
      firstName: ctx.firstName,
      intro: 'We received your payment, but the branch can no longer supply this order. We are refunding you in full. You do not need to do anything.',
      rows: [
        ['Order', esc(ctx.number)],
        ...(ctx.paymentReference ? [['Payment reference', esc(ctx.paymentReference)]] : []),
        ['Amount to refund', esc(naira(ctx.totalMinor))],
      ],
      link,
      linkLabel: 'View your order',
      textLines: [
        `We received your payment for pickup order ${ctx.number}, but the branch can no longer supply it.`,
        `A full refund of ${naira(ctx.totalMinor)} is being processed.`,
      ],
    });
    return { subject: `Refund in progress for pickup order ${ctx.number}`, html, text };
  },
};

function buildPickupEmail(kind, ctx) {
  const fn = builders[kind];
  if (!fn) throw new Error(`unknown pickup email kind: ${kind}`);
  return fn(ctx);
}

module.exports = { buildPickupEmail, KINDS: Object.keys(builders), DECLINE_LABELS, reservationLink, esc };
