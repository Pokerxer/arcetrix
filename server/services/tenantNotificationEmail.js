// services/tenantNotificationEmail.js
//
// Opt-in email digest for tenant alerts (stock + expiry). Called by
// tenantNotificationDelivery.deliverInsights at the end of a SCHEDULED run with
// the notices that run newly created, grouped per recipient:
//   - one email per user per run, never one per alert;
//   - only users with notificationPreferences.<cat>.email === true
//     (filtered before this is called), a verified email and status active;
//   - sendEmail returns { success:false } instead of throwing, so the result is
//     checked and logged; nothing here ever throws into the delivery job.

const MAX_LINES = 20;

const escape = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function adminBase() {
  const raw = (process.env.ADMIN_URL || '').trim().replace(/\/+$/, '');
  return /^https:\/\//.test(raw) ? raw : '';
}

function canEmail(recipient) {
  return !!recipient
    && typeof recipient.email === 'string' && recipient.email.includes('@')
    && recipient.isEmailVerified === true
    && (recipient.status === undefined || recipient.status === 'active');
}

function buildDigest(recipient, drafts) {
  const stock = drafts.filter((d) => d.type === 'low_stock_alert');
  const expiry = drafts.filter((d) => d.type === 'batch_expiry_alert');
  const parts = [];
  if (stock.length) parts.push(`${stock.length} low stock`);
  if (expiry.length) parts.push(`${expiry.length} expiry`);
  const subject = `Arcetrix Core: ${parts.join(' and ')} alert${drafts.length === 1 ? '' : 's'}`;
  const shown = drafts.slice(0, MAX_LINES);
  const base = adminBase();
  const lines = shown.map((d) => `- ${d.title}${d.message ? `: ${d.message}` : ''}`);
  if (drafts.length > shown.length) lines.push(`…and ${drafts.length - shown.length} more`);
  const inbox = base ? `${base}/notifications` : null;
  const settings = base ? `${base}/profile/notifications` : null;
  const greeting = recipient.firstName ? `Hello ${recipient.firstName},` : 'Hello,';
  const text = [
    greeting,
    '',
    'New alerts since the last check:',
    ...lines,
    '',
    inbox ? `Open your notifications: ${inbox}` : 'Open Notifications in Arcetrix Core for details.',
    settings ? `You get this email because you turned it on. Change it here: ${settings}` : 'You get this email because you turned it on in Account → Notifications.',
  ].join('\n');
  const html = `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5;color:#1f2937">
<p>${escape(greeting)}</p>
<p>New alerts since the last check:</p>
<ul>${shown.map((d) => `<li><strong>${escape(d.title)}</strong>${d.message ? ` — ${escape(d.message)}` : ''}</li>`).join('')}</ul>
${drafts.length > shown.length ? `<p>…and ${drafts.length - shown.length} more.</p>` : ''}
<p>${inbox ? `<a href="${escape(inbox)}">Open your notifications</a>` : 'Open Notifications in Arcetrix Core for details.'}</p>
<p style="color:#6b7280;font-size:12px">You get this email because you turned it on.${settings ? ` <a href="${escape(settings)}">Change email alerts</a>.` : ' Change it in Account → Notifications.'}</p>
</div>`;
  return { subject, text, html };
}

/**
 * @param {string} tenantId
 * @param {{recipient: object, drafts: object[]}[]} groups
 * @param {{ sendEmail?: Function }} [options] injectable for tests
 * @returns {Promise<{ emailed: number, failed: number, skipped: number }>}
 */
async function sendInsightDigests(tenantId, groups, options = {}) {
  const send = options.sendEmail || require('./email.service').sendEmail;
  let emailed = 0;
  let failed = 0;
  let skipped = 0;
  for (const { recipient, drafts } of groups) {
    if (!drafts?.length) continue;
    if (!canEmail(recipient)) { skipped += 1; continue; }
    try {
      const digest = buildDigest(recipient, drafts);
      const result = await send({ to: recipient.email, ...digest });
      if (result && result.success === false) {
        failed += 1;
        console.error(`notification digest not sent tenant=${tenantId} user=${recipient._id}: ${result.error || 'unknown error'}`);
      } else emailed += 1;
    } catch (error) {
      failed += 1;
      console.error(`notification digest threw tenant=${tenantId} user=${recipient._id}: ${error.message}`);
    }
  }
  return { emailed, failed, skipped };
}

module.exports = { sendInsightDigests, buildDigest, canEmail };
