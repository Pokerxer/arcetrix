'use strict';
// POST /api/tenants/apply for a business outside Nigeria (Arcetrix Core, flag-gated).
// Only reached when body.market names a non-NG market; Nigerian applications keep their
// existing route untouched. Unlike the bare `validate` middleware (a no-op server-wide),
// this route ENFORCES its rules and answers 400 with stable codes.
const { body, validationResult } = require('express-validator');
const { registry, validateAddress, normalizePostcode, ermAvailable } = require('../services/markets');

const ID_TYPES = ['International Passport', 'National ID card', 'Driving licence'];

function isInternationalApplication(req) {
  const m = req.body?.market;
  return typeof m === 'string' && m.trim() !== '' && m.trim().toUpperCase() !== 'NG';
}

/** next('route') hands Nigerian (or market-less) applications to the original route. */
function onlyInternational(req, res, next) {
  return isInternationalApplication(req) ? next() : next('route');
}

function resolveApplyMarket(req, res, next) {
  let market = null;
  try { market = registry.get(String(req.body.market).trim().toUpperCase()); } catch { /* unknown id */ }
  if (!market || !ermAvailable(market)) {
    return res.status(400).json({
      success: false, code: 'MARKET_SIGNUP_UNAVAILABLE',
      message: 'Sign-up is not open for this country yet',
    });
  }
  req.applyMarket = market;
  next();
}

const rules = [
  body('businessName').trim().notEmpty().isLength({ max: 100 }),
  body('slug').trim().matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  body('businessType').trim().notEmpty().isLength({ max: 60 }),
  body('addressFormatted').trim().notEmpty(),
  body('addressLat').optional({ values: 'falsy' }).isFloat({ min: -90, max: 90 }),
  body('addressLon').optional({ values: 'falsy' }).isFloat({ min: -180, max: 180 }),
  body('street').trim().notEmpty(),
  body('city').trim().notEmpty(),
  // Sanitiser normalises (custom() results are not written back); custom() then validates.
  body('postcode')
    .customSanitizer((value, { req }) => normalizePostcode(req.applyMarket, value))
    .custom((value, { req }) => {
      const m = req.applyMarket;
      const r = validateAddress(m, { country: m.country, street: req.body.street, city: req.body.city,
        postcode: value, province: req.body.state, state: req.body.state });
      if (!r.ok) throw new Error(r.errors.map((e) => `${e.field}:${e.code}`).join(','));
      return true;
    }),
  body('contactName').trim().isLength({ min: 2, max: 80 }),
  body('contactRole').trim().isIn(['Owner', 'Director', 'Manager', 'Partner', 'Staff']),
  body('email').isEmail().normalizeEmail(),
  // E.164 in the market's calling code, e.g. +447700900123.
  body('phone').customSanitizer((v) => String(v || '').replace(/[\s()-]/g, ''))
    .custom((v, { req }) => /^\+\d{7,15}$/.test(v) && v.startsWith(req.applyMarket.phone.callingCode))
    .withMessage('PHONE_NOT_IN_MARKET'),
  body('companyNumber').trim().matches(/^[A-Za-z0-9 -]{2,30}$/),
  body('vatNumber').optional({ values: 'falsy' }).trim().matches(/^[A-Za-z0-9 -]{4,20}$/),
  body('idType').trim().isIn(ID_TYPES),
  body('idNumber').trim().matches(/^[A-Za-z0-9-]{5,30}$/),
  body('bankName').trim().notEmpty().isLength({ max: 80 }),
  // IBAN (EU/CH) or local account number (UK sort code + account) — format checked by the provider later.
  body('bankAccountNumber').customSanitizer((v) => String(v || '').replace(/\s/g, '').toUpperCase())
    .matches(/^[A-Z0-9-]{6,34}$/),
  body('bankAccountName').trim().isLength({ min: 3, max: 100 }),
  body('ageConfirmed').custom((v) => v === true),
  body('termsAccepted').custom((v) => v === true),
  body('dataConsent').custom((v) => v === true),
  body('plan').optional().isIn(['free_trial', 'starter', 'growth', 'pro', 'enterprise', 'venue']),
];

function enforce(req, res, next) {
  const result = validationResult(req);
  if (result.isEmpty()) return next();
  const errors = {};
  for (const e of result.array()) errors[e.path] ??= e.msg;
  return res.status(400).json({ success: false, code: 'APPLICATION_INVALID', message: 'Please correct the highlighted fields', errors });
}

/**
 * Markets a business may sign up in right now. Nigeria always; others only while the
 * flag is on AND the market is allowlisted (ermAvailable). Public: exposes form rules only.
 */
function signupMarkets(env = process.env) {
  const latest = new Map();
  for (const m of registry.list()) {
    if (m.status === 'retired') continue;
    const prev = latest.get(m.id);
    if (!prev || m.version > prev.version) latest.set(m.id, m);
  }
  return [...latest.values()]
    .filter((m) => m.id === 'NG' || ermAvailable(m, env))
    .sort((a, b) => (a.id === 'NG' ? -1 : b.id === 'NG' ? 1 : a.name.localeCompare(b.name)))
    .map((m) => ({
      id: m.id,
      name: m.name,
      country: m.country,
      currency: m.currency,
      defaultLocale: m.defaultLocale,
      callingCode: m.phone.callingCode,
      postcode: { required: m.address.postcode.required, pattern: m.address.postcode.pattern },
      subdivisionLabel: m.address.subdivisionLabel,
    }));
}

function listSignupMarkets(req, res) {
  res.set('Cache-Control', 'no-store');
  res.json({ success: true, data: { markets: signupMarkets() } });
}

const internationalApplyChain = [resolveApplyMarket, ...rules, enforce];

/** Run middlewares in order; stop when one responds instead of calling next(). */
function runChain(chain, req, res, done) {
  let i = 0;
  const step = (err) => {
    if (err) return done(err);
    if (i >= chain.length) return done();
    const mw = chain[i++];
    try { const r = mw(req, res, step); if (r && typeof r.catch === 'function') r.catch(done); }
    catch (e) { done(e); }
  };
  step();
}

/**
 * Single /apply route: international applications get the enforced chain, everything else
 * gets `nigerianChain` exactly as before. (Two POST /apply declarations looked like dead
 * code to routeDeclarationUniqueness and relied on next('route').)
 */
function selectApplyChain(nigerianChain) {
  return (req, res, next) => runChain(isInternationalApplication(req) ? internationalApplyChain : nigerianChain, req, res, next);
}

module.exports = { onlyInternational, selectApplyChain, runChain, internationalApplyChain, isInternationalApplication, ID_TYPES, signupMarkets, listSignupMarkets };
