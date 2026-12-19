'use strict';
const { AppError } = require('../../utils/errors');
// Stable machine codes so clients can translate; message is English fallback.
function marketError(code, message, statusCode = 400, details) {
  return Object.assign(new AppError(message, statusCode), { code, details });
}
module.exports = { marketError };
