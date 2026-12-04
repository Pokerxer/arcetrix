'use strict';

const { Schema, model, models } = require('mongoose');

const reference = ref => ({ type: Schema.Types.ObjectId, ref });
const money = () => ({ type: Number, min: 0, max: 10_000_000_000, default: 0 });
// The client sends explicit null to clear an override, and stock observations
// may be fractional. Custom validators run on null (min/max do not), so the
// integer check must accept null itself or every marketplace save is rejected.
const integer = value => value == null || Number.isInteger(value);
const quantity = () => ({ type: Number, min: 0, max: 100_000_000, validate: integer, default: 0 });
const percentage = () => ({ type: Number, min: 0, max: 100, default: 0 });
const text = maxlength => ({ type: String, trim: true, maxlength });

const offerSchema = new Schema({
  supplierId: reference('BusinessSourcingSupplier'),
  tenantId: reference('Tenant'),
  subProductId: reference('SubProduct'),
  productId: reference('Product'),
  sizeId: reference('Size'),
  warehouseId: reference('Warehouse'),
  marketplaceAutomatic: Boolean,
  /** True on the server-synthesized offer for manual-cost lines (no supplier). */
  manualCost: Boolean,
  unitsPerRequested: Number,
  packSize: Number,
  availableQuantity: quantity(),
  allocatedQuantity: quantity(),
  minimumQuantity: quantity(),
  unitCost: money(),
  transportCost: money(),
  leadDays: { type: Number, min: 0, max: 365, validate: integer },
  verifiedAt: Date,
  validUntil: Date,
  alternativeName: text(180),
  alternativeSizeName: text(300),
  reference: text(240),
  notes: text(1500),
}, { _id: false });

const pricingSchema = new Schema({
  allocatedQuantity: Number,
  procurementCost: Number,
  transportationCost: Number,
  landedCost: Number,
  grossRevenue: Number,
  discount: Number,
  netRevenue: Number,
  grossProfit: Number,
  grossMarginPercent: Number,
  markupPercent: Number,
  belowMinimum: Boolean,
  minimumUnitPrice: Number,
}, { _id: false });

const sourcingSchema = new Schema({
  request: { ...reference('BusinessRequest'), required: true },
  organization: { ...reference('BusinessAccount'), required: true },
  itemId: { type: Schema.Types.ObjectId, required: true },
  status: { type: String, enum: ['sourcing', 'available', 'partial', 'unavailable'], default: 'sourcing' },
  quotes: { type: [offerSchema], validate: values => values.length <= 25 },
  proposedUnitPrice: money(),
  sellingMarkupPercent: { type: Number, min: 0 },
  taxPercent: { type: Number, min: 0, max: 100 },
  // Name to quote this line under when the catalogue has no matching product.
  quotedName: { type: String, trim: true, maxlength: 200 },
  manualUnitCost: { type: Number, min: 0, max: 10_000_000_000 },
  packSizeOverride: { type: Number, min: 1, max: 100_000, validate: integer },
  manualPackSize: { type: Number, min: 1, max: 100_000, validate: integer },
  discountPercent: percentage(),
  packagingCost: money(),
  handlingCost: money(),
  processingCost: money(),
  minimumMarginPercent: percentage(),
  pricing: pricingSchema,
  overrideReason: text(500),
  overrideBy: reference('User'),
  notes: text(3000),
  updatedBy: { ...reference('User'), required: true },
}, { timestamps: true, optimisticConcurrency: true });

sourcingSchema.index({ request: 1, itemId: 1 }, { unique: true });

module.exports = models.BusinessSourcing || model('BusinessSourcing', sourcingSchema);
