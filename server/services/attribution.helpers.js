'use strict';

// Google click identifiers. `gclid` is the ordinary web click; `wbraid` and
// `gbraid` are its privacy-preserving iOS equivalents. Google attributes a
// conversion to the MOST RECENT click, so a fresh id in the query string
// always supersedes a stored one.
//
// Everything here is pure: `now` is a parameter, never read from the clock.
// These values arrive in a query string typed by a stranger and end up in the
// database and in a Google Ads API call, so they are validated, not trusted.

const CLICK_ID_WINDOW_DAYS = 90;          // Google's conversion window
const CLICK_ID_MAX_LENGTH  = 512;
const CLICK_ID_PATTERN     = /^[A-Za-z0-9_-]+$/;

// Highest priority first.
const CLICK_ID_TYPES = ['gclid', 'wbraid', 'gbraid'];

function normaliseClickId(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > CLICK_ID_MAX_LENGTH) return null;
  if (!CLICK_ID_PATTERN.test(trimmed)) return null;
  return trimmed;
}

// First valid id in priority order, or null.
function firstValid(bag) {
  if (!bag || typeof bag !== 'object') return null;
  for (const type of CLICK_ID_TYPES) {
    const value = normaliseClickId(bag[type]);
    if (value) return { value, type };
  }
  return null;
}

function parseDate(value) {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function pickClickId({ query, stored, now, windowDays = CLICK_ID_WINDOW_DAYS } = {}) {
  const at = parseDate(now) || new Date(0);

  // A fresh click always wins, and is captured as of now.
  const fromQuery = firstValid(query);
  if (fromQuery) return { ...fromQuery, capturedAt: at };

  // Otherwise fall back to the stored click, if it is still in window.
  const fromStored = firstValid(stored);
  if (!fromStored) return null;

  const capturedAt = parseDate(stored.capturedAt);
  if (!capturedAt) return null;                       // no provenance → untrustworthy

  const ageDays = (at.getTime() - capturedAt.getTime()) / 86_400_000;
  if (ageDays > windowDays || ageDays < 0) return null;

  return { ...fromStored, capturedAt };
}

// Paid-traffic markers in utm_medium, lower-cased.
const PAID_MEDIUMS = new Set(['cpc', 'ppc', 'paid', 'paidsearch', 'paid_search']);

const REFERRER_SOURCES = [
  [/(^|\.)google\./i,      'google'],
  [/(^|\.)facebook\./i,    'facebook'],
  [/(^|\.)instagram\./i,   'instagram'],
  [/(^|\.)youtube\./i,     'youtube'],
  [/(^|\.)(twitter|x)\./i, 'twitter'],
];

// A paid Google click and an organic Google visit were previously both stored
// as 'google'. Grouping spend reports by source therefore blended the traffic
// we pay for with the traffic we get free.
function classifySource({ clickId, utmMedium, referrer } = {}) {
  if (normaliseClickId(clickId)) return 'google_paid';
  if (typeof utmMedium === 'string' && PAID_MEDIUMS.has(utmMedium.trim().toLowerCase())) return 'google_paid';

  if (typeof referrer === 'string' && referrer) {
    let host = '';
    try { host = new URL(referrer).hostname; } catch { host = ''; }
    if (host) {
      for (const [pattern, source] of REFERRER_SOURCES) {
        if (pattern.test(host)) return source;
      }
      return 'referral';
    }
  }

  return 'direct';
}

module.exports = {
  CLICK_ID_WINDOW_DAYS,
  CLICK_ID_MAX_LENGTH,
  PAID_MEDIUMS,
  normaliseClickId,
  pickClickId,
  classifySource,
};
