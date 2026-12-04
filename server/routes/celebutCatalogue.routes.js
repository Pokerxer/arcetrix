'use strict';

const { createHash, timingSafeEqual } = require('node:crypto');
const router = require('express').Router();
const asyncHandler = require('../utils/asyncHandler');
const { AppError, UnauthorizedError, ValidationError } = require('../utils/errors');
const catalogue = require('../services/celebutCatalogue.service');

const objectId = /^[a-f0-9]{24}$/i;

router.use((req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  if (req.method === 'POST' && req.path === '/retry-alerts') {
    const secret = process.env.CELEBUT_ALERT_WORKER_SECRET;
    const authorization = req.get('Authorization') || '';
    const hash = value => createHash('sha256').update(value).digest();
    if (!secret || !timingSafeEqual(hash(authorization), hash('Bearer ' + secret))) {
      return next(new UnauthorizedError('Invalid alert worker key'));
    }
    return next();
  }
  const digest = process.env.CELEBUT_CATALOGUE_KEY_SHA256;
  const ids = [...new Set((process.env.CELEBUT_CATALOGUE_PRODUCT_IDS || '')
    .split(',').map(id => id.trim().toLowerCase()))];
  if (!/^[a-f0-9]{64}$/.test(digest || '') || ids.length > 250 || ids.some(id => !objectId.test(id))) {
    return next(new AppError('Celebut catalogue is unavailable', 503, true));
  }

  const orders = req.path === '/orders' || req.path.startsWith('/orders/');
  const expected = orders ? process.env.CELEBUT_ORDERS_KEY_SHA256 : digest;
  if (orders && (!/^[a-f0-9]{64}$/.test(expected || '') || expected === digest)) {
    return next(new AppError('Celebut order integration is unavailable', 503, true));
  }
  const match = /^Bearer (dhc_[a-f0-9]{64})$/i.exec(req.get('Authorization') || '');
  if (!match || !timingSafeEqual(createHash('sha256').update(match[1]).digest(), Buffer.from(expected, 'hex'))) {
    res.set('WWW-Authenticate', 'Bearer realm="Celebut catalogue"');
    return next(new UnauthorizedError('Invalid Celebut API key'));
  }
  req.celebutProductIds = ids;
  next();
});

router.get('/products', asyncHandler(async (req, res) => {
  const { limit = '50', cursor } = req.query;
  if (Object.keys(req.query).some(key => key !== 'limit' && key !== 'cursor') ||
      typeof limit !== 'string' || !/^(?:[1-9][0-9]?|100)$/.test(limit) ||
      (cursor !== undefined && (typeof cursor !== 'string' || !objectId.test(cursor)))) {
    throw new ValidationError('Use a limit from 1 to 100 and a valid cursor');
  }
  res.json({ success: true, ...await catalogue.listProducts(req.celebutProductIds, Number(limit), cursor) });
}));

router.get('/products/:id', asyncHandler(async (req, res) => {
  if (!objectId.test(req.params.id)) throw new ValidationError('Invalid product ID');
  res.json({ success: true, data: await catalogue.getProduct(req.celebutProductIds, req.params.id.toLowerCase()) });
}));

router.post('/orders', asyncHandler(async (req, res) => {
  const orders = require('../services/celebutOrders');
  const { order, replayed } = await orders.submit(req.celebutProductIds, req.body);
  const { deliverAlert } = require('../services/celebutOrderAlerts');
  await deliverAlert(order._id).catch(() => console.error('Celebut order alert queued', order.orderNumber));
  res.status(replayed ? 200 : 201).json({ success: true, data: await orders.summarize(order) });
}));

router.get('/orders/:number', asyncHandler(async (req, res) => {
  res.json({ success: true, data: await require('../services/celebutOrders').getOrder(req.params.number) });
}));

router.post('/retry-alerts', asyncHandler(async (req, res) => {
  await require('../services/celebutOrderAlerts').sweepAlerts();
  await require('../services/celebutOrderUpdates').sweepUpdates();
  res.json({ success: true });
}));

router.all(['/products', '/products/:id'], (req, res) => {
  res.set('Allow', 'GET, HEAD, OPTIONS');
  res.status(req.method === 'OPTIONS' ? 204 : 405).send();
});

module.exports = router;
