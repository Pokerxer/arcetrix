// services/verification.service.js
const { randomInt } = require('node:crypto');

// The store is local to the process and codes expire after ten minutes.
const verificationStore = new Map();
const VALIDITY_MS = 10 * 60 * 1000;
const keyFor = (email, scope) => `${scope}:${email.toLowerCase()}`;

/**
 * Generate a 6-digit verification code
 * @returns {string} 6-digit code
 */
const generateVerificationCode = () => {
  return String(randomInt(100000, 1000000));
};

/**
 * Store verification code for email
 * @param {string} email - User email
 * @param {string} code - Verification code
 * @param {object} userData - Temporary user data
 */
const storeVerificationCode = (email, code, userData = null, scope = 'account') => {
  const key = keyFor(email, scope);
  const record = { code, userData, expiresAt: Date.now() + VALIDITY_MS, attempts: 0 };
  verificationStore.set(key, record);

  setTimeout(() => {
    if (verificationStore.get(key) === record) verificationStore.delete(key);
  }, VALIDITY_MS).unref();
};

/**
 * Verify code for email
 * @param {string} email - User email
 * @param {string} code - Verification code
 * @returns {object|null} User data if verified, null otherwise
 */
const verifyCode = (email, code, scope = 'account') => {
  const key = keyFor(email, scope);
  const record = verificationStore.get(key);
  
  if (!record) {
    return { valid: false, message: 'Verification code expired. Please request a new one.' };
  }
  
  if (record.expiresAt <= Date.now()) {
    verificationStore.delete(key);
    return { valid: false, message: 'Verification code expired. Please request a new one.' };
  }
  
  // Max 3 attempts
  if (record.attempts >= 3) {
    verificationStore.delete(key);
    return { valid: false, message: 'Too many failed attempts. Please request a new code.' };
  }
  
  if (record.code !== code) {
    record.attempts += 1;
    return { valid: false, message: `Invalid code. ${3 - record.attempts} attempts remaining.` };
  }
  
  // Code verified - clean up and return user data
  const userData = record.userData;
  verificationStore.delete(key);
  
  return { valid: true, userData };
};

/**
 * Get pending verification data
 * @param {string} email - User email
 * @returns {object|null} Verification record
 */
const getVerificationData = (email, scope = 'account') => {
  const record = verificationStore.get(keyFor(email, scope));
  return record?.expiresAt > Date.now() ? record : null;
};

const hasPendingVerification = (email, scope = 'account') =>
  Boolean(getVerificationData(email, scope));

const resendVerificationCode = (email, scope = 'account') => {
  const record = getVerificationData(email, scope);
  if (!record) {
    return { success: false, message: 'No pending verification found. Please register again.' };
  }
  const code = generateVerificationCode();
  storeVerificationCode(email, code, record.userData, scope);
  return { success: true, code };
};

module.exports = {
  generateVerificationCode,
  storeVerificationCode,
  verifyCode,
  getVerificationData,
  hasPendingVerification,
  resendVerificationCode,
};
