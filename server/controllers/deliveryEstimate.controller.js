// controllers/deliveryEstimate.controller.js
//
// Public pre-checkout delivery estimate — audit item 2.
// No auth: guests quote too. Reads cart lines + destination only; the pricing
// is computed server-side (weight × destination zone) and never exposes
// costPrice or internal tenant data.
const asyncHandler = require('express-async-handler');
const { body } = require('express-validator');
const { ValidationError } = require('../utils/errors');
const { estimateDelivery } = require('../services/delivery/estimate.service');
const { getParcelCheckoutRate } = require('../services/delivery/checkoutParcel.service');
const { applyFirstOrderPerk } = require('./shipping.controller');

const isCheckoutQuote = req => req.query.checkout === 'true';
const estimateValidations = [
  body('items').isArray({ min: 1 }).withMessage('Cart must contain at least one item')
    .bail().custom((items, { req }) => isCheckoutQuote(req) || items.length <= 50)
    .withMessage('Preview estimates support up to 50 items'),
  body('items.*.subProductId').isMongoId().withMessage('Each item needs a valid product id'),
  body('items.*.sizeId').optional({ nullable: true }).isMongoId(),
  body('items.*.quantity').isInt({ min: 1, max: Number.MAX_SAFE_INTEGER }).withMessage('Item quantity must be a positive whole number').toInt(),
  body('destination.state').isString().trim().isLength({ min: 1, max: 80 }).withMessage('A destination state is required'),
  body('destination.lga').optional({ nullable: true }).isString().trim().isLength({ max: 80 }),
  // The delivery option the customer picked (doorstep default). 'pickup' is
  // only priced when the rate table marks it checkout-available.
  body('option').optional({ nullable: true }).isString().trim().isIn(['doorstep', 'pickup'])
    .withMessage('Choose a valid delivery option'),
];

const estimateDeliveryOptions = asyncHandler(async (req, res) => {
  const { items, destination = {} } = req.body;
  if (isCheckoutQuote(req)) {
    const { validateCartItems } = require('../services/cart.service');
    let subtotalMinor = 0;
    // Limit concurrent stock checks while allowing larger wholesale carts.
    for (let start = 0; start < items.length; start += 50) {
      const batch = items.slice(start, start + 50);
      const results = await validateCartItems(batch, { checkout: true });
      if (results.some(line => !['ok', 'price_changed'].includes(line.status))) {
        throw new ValidationError('Your cart has changed. Review your items to get a new delivery quote.');
      }
      subtotalMinor += results.reduce((sum, line, index) => sum + Math.round(line.currentPrice * batch[index].quantity * 100), 0);
    }
    const subtotal = subtotalMinor / 100;
    const rate = await getParcelCheckoutRate({
      items, state: destination.state, lga: destination.lga, subtotal, option: req.body.option,
    });
    const data = await applyFirstOrderPerk(rate, { user: req.user, subtotal, state: destination.state });
    return res.json({ success: true, data });
  }
  const data = await estimateDelivery({ items, destination });
  res.json({ success: true, data });
});

module.exports = { estimateValidations, estimateDeliveryOptions };
