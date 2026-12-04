'use strict';

const KORAPAY_MINIMUM = 100;
const minor = value => Math.round(Number(value) * 100);
const collectedMinor = order => (order.whatsappPaymentReceipts || [])
  .reduce((sum, receipt) => sum + minor(receipt.amount), 0);
const balanceMinor = order => Math.max(0, minor(order.totalAmount) - collectedMinor(order));
const matchesReceipt = (receipt, reference) => [receipt.reference, receipt.transactionId].includes(reference);

module.exports = { KORAPAY_MINIMUM, minor, collectedMinor, balanceMinor, matchesReceipt };
