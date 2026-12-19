'use strict';
// Delivery handover state machine with the failed-age-check return path.
// Pure: returns the next state; the caller persists it. Replaying an event id is a no-op.
const { marketError } = require('./errors');

const TRANSITIONS = {
  out_for_delivery: ['delivered', 'age_check_failed', 'recipient_unavailable'],
  age_check_failed: ['returning_to_store'],
  recipient_unavailable: ['returning_to_store'],
  returning_to_store: ['returned_to_store'],
  delivered: [],
  returned_to_store: [],
};

function applyHandoverEvent(shipment, event, market) {
  const history = shipment.history || [];
  if (history.some((h) => h.eventId === event.eventId)) return { shipment, changed: false };
  const allowed = TRANSITIONS[shipment.state] || [];
  if (!allowed.includes(event.to))
    throw marketError('HANDOVER_INVALID_TRANSITION', `${shipment.state} -> ${event.to} not allowed`, 409);

  const extra = {};
  if (event.to === 'delivered') {
    if (market.delivery.unattendedAlcoholHandover === false && event.attended !== true)
      throw marketError('UNATTENDED_HANDOVER_FORBIDDEN', 'Alcohol must be handed to a person', 409);
    if (market.delivery.ageCheckAtHandover === true) {
      const age = event.ageCheck;
      if (!age || age.passed !== true || !age.method || !age.checkedBy)
        throw marketError('AGE_CHECK_REQUIRED', 'A passed age check is required to complete delivery', 409);
    }
  }
  if (event.to === 'age_check_failed') {
    // Goods go back; the retailer (who took the payment) issues the refund.
    extra.refund = { required: true, owner: market.payments.checkoutOwner, reason: 'age_check_failed' };
  }
  if (event.to === 'returned_to_store') {
    if (!['restock', 'quarantine'].includes(event.disposition))
      throw marketError('RETURN_DISPOSITION_REQUIRED', 'Choose restock or quarantine for returned goods', 400);
    extra.disposition = event.disposition;
  }
  const record = { eventId: event.eventId, from: shipment.state, to: event.to, at: event.at || new Date(), by: event.by, ...extra };
  return {
    shipment: { ...shipment, state: event.to, history: [...history, record], ...extra },
    changed: true,
  };
}

module.exports = { applyHandoverEvent, TRANSITIONS };
