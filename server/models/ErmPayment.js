// One Korapay checkout for a tenant's ERM plan (+ add-ons) for N months.
// The plan/months/add-ons/amount live HERE, not in gateway metadata: Korapay
// allows only five metadata keys and the server must not trust the client.
// See docs/superpowers/specs/RESUME-erm-korapay-billing.md.

const mongoose = require('mongoose');

const ermPaymentSchema = new mongoose.Schema(
  {
    tenant: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    provider: { type: String, enum: ['korapay'], default: 'korapay' },
    reference: { type: String, required: true, unique: true },
    planKey: { type: String, required: true },
    months: { type: Number, enum: [1, 3, 6, 12], required: true },
    addOns: {
      type: [{ _id: false, type: { type: String, enum: ['extra_shop', 'extra_warehouse'] }, quantity: Number }],
      default: [],
    },
    amount: { type: Number, required: true },
    currency: { type: String, default: 'NGN' },
    status: { type: String, enum: ['pending', 'paid', 'failed', 'needs_review'], default: 'pending', index: true },
    issue: String,
    authorizationUrl: String,
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    paidAt: Date,
    paidAmount: Number,
    appliedAs: { type: String, enum: ['extend', 'restart'] },
    periodStart: Date,
    periodEnd: Date,
  },
  { timestamps: true }
);

module.exports = mongoose.models.ErmPayment || mongoose.model('ErmPayment', ermPaymentSchema);
