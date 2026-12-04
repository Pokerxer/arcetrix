'use strict';

const { createHash } = require('node:crypto');

const supportsGuest = provider => provider === 'korapay' || provider === 'opay';

function checkoutActor(req, provider) {
  if (req.user) return req.user;
  const key = req.get('Idempotency-Key');
  if (!supportsGuest(provider) || typeof key !== 'string' ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(key)) return undefined;

  const guestCheckout = createHash('sha256').update(`guest-checkout:${key}`).digest('hex');
  return { guestCheckout };
}

const subject = actor => actor?.guestCheckout || (actor?._id && String(actor._id));
const ownership = actor => actor?.guestCheckout ? { guestCheckout: actor.guestCheckout } : { user: actor?._id };
const ownsClaim = (actor, claim) => Boolean(claim && (actor?.guestCheckout
  ? !claim.user && claim.guestCheckout === actor.guestCheckout
  : actor?._id && !claim.guestCheckout && String(claim.user) === String(actor._id)));

module.exports = { checkoutActor, subject, ownership, ownsClaim, supportsGuest };
