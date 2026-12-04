'use strict';

const rateLimit = require('express-rate-limit');

function emailLimit(windowMs, max, message) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message },
    validate: { xForwardedForHeader: false, forwardedHeader: false },
  });
}

module.exports = {
  verifyEmailLimit: emailLimit(15 * 60 * 1000, 15, 'Too many email verification attempts. Please try again later.'),
  sendEmailCodeLimit: emailLimit(60 * 60 * 1000, 5, 'Too many email verification requests. Please try again later.'),
};
