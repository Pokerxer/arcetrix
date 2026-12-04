'use strict';

// Express's matched route is a template, including for token-bearing routes.
function routeLabel(req) {
  return typeof req.route?.path === 'string' ? req.route.path : '(unmatched route)';
}

function requestLogger(req, res, next) {
  if (process.env.NODE_ENV === 'development') {
    res.once('finish', () => console.log(`${req.method} ${routeLabel(req)} ${res.statusCode}`));
  }
  next();
}

module.exports = requestLogger;
module.exports.routeLabel = routeLabel;
