'use strict';

/**
 * Who is really signing in: the browser's user-agent and IP for the sessions
 * list ("Where you're signed in") and the security activity.
 *
 * The admin dashboard signs in server-side through NextAuth, so the API only
 * ever sees the Next server's user-agent and IP. The admin server may forward
 * the browser's values in two headers, but they are believed ONLY when the
 * request also carries the shared secret from AUTH_CLIENT_FORWARD_SECRET
 * (constant-time compare, min 32 chars). Anyone else's headers are ignored and
 * the request's own values are used, exactly as before.
 *
 * These values are display/audit data only: nothing here may feed an auth
 * decision (rate limits, lockouts and token checks keep using req.ip).
 */

const crypto = require('crypto');
const net = require('net');

const SECRET_HEADER = 'x-client-forward-secret';
const UA_HEADER = 'x-client-user-agent';
const IP_HEADER = 'x-client-ip';
const MAX_UA = 512;
const MIN_SECRET_LENGTH = 32;

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function isTrustedForwarder(req) {
  const secret = process.env.AUTH_CLIENT_FORWARD_SECRET;
  if (typeof secret !== 'string' || secret.length < MIN_SECRET_LENGTH) return false;
  const presented = req?.get?.(SECRET_HEADER);
  if (typeof presented !== 'string' || presented.length === 0) return false;
  return safeEqual(presented, secret);
}

/** Printable ASCII only, capped; '' when nothing usable is left. */
function cleanUserAgent(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/[^\x20-\x7E]/g, '').trim().slice(0, MAX_UA);
}

/** A bare IPv4/IPv6 literal (v4-mapped v6 unwrapped), else ''. */
function cleanIp(value) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim().slice(0, 64);
  const unwrapped = trimmed.toLowerCase().startsWith('::ffff:') && net.isIPv4(trimmed.slice(7))
    ? trimmed.slice(7)
    : trimmed;
  return net.isIP(unwrapped) ? unwrapped : '';
}

/**
 * @returns {{ ipAddress: string|undefined, userAgent: string|undefined, forwarded: boolean }}
 */
function getClientContext(req) {
  const ownUa = cleanUserAgent(req?.get?.('User-Agent')) || undefined;
  const ownIp = req?.ip || undefined;
  if (!isTrustedForwarder(req)) return { ipAddress: ownIp, userAgent: ownUa, forwarded: false };

  const ua = cleanUserAgent(req.get(UA_HEADER));
  const ip = cleanIp(req.get(IP_HEADER));
  return {
    ipAddress: ip || ownIp,
    userAgent: ua || ownUa,
    forwarded: Boolean(ua || ip),
  };
}

module.exports = {
  getClientContext,
  SECRET_HEADER,
  UA_HEADER,
  IP_HEADER,
  MAX_UA,
  MIN_SECRET_LENGTH,
};
