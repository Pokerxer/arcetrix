'use strict';
const mongoose = require('mongoose');
const Order = require('../models/Order');
const { ForbiddenError, ValidationError, ConflictError } = require('../utils/errors');

async function confirmSettlement(order, actor, { action, reference, notes, amount }) {
  if (!['admin', 'super_admin'].includes(actor?.role)) throw new ForbiddenError('Platform settlement access required');
  if (action !== 'mark_paid' || typeof reference !== 'string' || !reference.trim() || reference.length > 120 ||
      amount == null || !Number.isFinite(Number(amount)) ||
      Math.round(Number(amount) * 100) !== Math.round(order.totalAmount * 100)) {
    throw new ValidationError('Provide the verified bank reference and the full amount received');
  }
  const session = await mongoose.startSession();
  let saved;
  try {
    await session.withTransaction(async () => {
      saved = await Order.findOne({ _id: order._id, source: 'celebut', paymentStatus: 'pending',
        status: { $in: ['pending', 'confirmed', 'processing'] } }).session(session);
      if (!saved) throw new ConflictError('Celebut order settlement requires reconciliation');
      saved.set({
        paymentStatus: 'paid', paidAt: new Date(), 'celebut.settlementReference': reference.trim(),
        paymentDetails: { method: 'bank_transfer', reference: reference.trim(), notes, markedPaidBy: actor._id },
      });
      const groups = await require('./merchantFulfillment').prepare(saved, { session, afterCelebutSettlement: true });
      saved.$locals.deferAccounting = true;
      await saved.save({ session });
      // merchantFulfillmentVersion is immutable in the schema, so Mongoose silently drops the
      // value prepare() assigns to this already-saved order. Celebut is the one flow that
      // allocates after creation; record the version directly, only if it is still unset.
      if (groups.length) {
        const version = groups[0].fulfillmentVersion === 2 ? 2 : 1;
        await Order.collection.updateOne({ _id: saved._id, merchantFulfillmentVersion: null },
          { $set: { merchantFulfillmentVersion: version } }, { session });
      }
    });
  } catch (error) {
    if (error.code === 11000) throw new ConflictError('Settlement reference has already been recorded');
    throw error;
  } finally { await session.endSession(); }
  await require('./accounting.orders').captureOrderAccounting(saved);
  return saved;
}
module.exports = { confirmSettlement };
