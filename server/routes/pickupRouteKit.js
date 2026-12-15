'use strict';
// Shared plumbing for every pickup router: feature flag (D2), JSON error shape
// { success:false, code, message, ...extra }, and the trailing 404.
function pickupFeatureFlag(req, res, next) {
  if (process.env.PICKUP_FEATURE_ENABLED !== 'true') {
    return res.status(404).json({ success: false, code: 'NOT_FOUND', message: 'Not found' });
  }
  return next();
}

const CODE_BY_STATUS = { 400: 'VALIDATION_ERROR', 401: 'UNAUTHORIZED', 403: 'FORBIDDEN', 404: 'NOT_FOUND', 409: 'CONFLICT', 422: 'UNPROCESSABLE', 423: 'LOCKED', 429: 'RATE_LIMITED' };

function pickupErrorHandler(label) {
  // eslint-disable-next-line no-unused-vars
  return (err, req, res, _next) => {
    let status = err.statusCode || err.status || 500;
    if (err?.name === 'ValidationError' && !err.statusCode) status = 400;
    if (err?.name === 'CastError') status = 404;
    const code = status >= 500 && status !== 501 && status !== 502 && status !== 503
      ? 'INTERNAL_ERROR'
      : (typeof err.code === 'string' && err.code ? err.code : CODE_BY_STATUS[status] || 'ERROR');
    if (code === 'INTERNAL_ERROR') console.error(`[${label}]`, err);
    res.status(status).json({
      success: false, code,
      message: code === 'INTERNAL_ERROR' ? 'Something went wrong' : err.message,
      ...(status < 500 || status === 502 || status === 503 ? err.extra || {} : {}),
    });
  };
}

const notFound = (req, res) => res.status(404).json({ success: false, code: 'NOT_FOUND', message: 'Not found' });
const ok = (res, data, status = 200) => res.status(status).json({ success: true, data });

module.exports = { pickupFeatureFlag, pickupErrorHandler, notFound, ok };
