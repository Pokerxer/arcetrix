const { randomUUID } = require('node:crypto');
const User = require('../models/User');
const { ForbiddenError, ValidationError } = require('../utils/errors');

const WINDOW_MS = 30 * 86400000;
const MAX_EVENTS = 16;
const CONSENT_NOTICE_VERSION = 1;
const KEY = /^(subcategory|category|subtype|type|brand):[a-z0-9][a-z0-9_-]{0,63}$/;

function normalizeEvent(event, timestamp) {
  if (!['search', 'view'].includes(event?.source) || !Array.isArray(event.keys) ||
      !event.keys.length || event.keys.length > 12 ||
      !event.keys.every(key => typeof key === 'string' && KEY.test(key))) return null;
  return { source: event.source, keys: [...new Set(event.keys)], timestamp };
}

function recentEvents(events, now) {
  if (!Array.isArray(events)) return [];
  return events.slice(0, MAX_EVENTS).filter(event => Number.isSafeInteger(event?.timestamp) &&
    event.timestamp <= now && event.timestamp > now - WINDOW_MS)
    .map(event => normalizeEvent(event, event.timestamp)).filter(Boolean)
    .sort((a, b) => b.timestamp - a.timestamp);
}

async function accountShopInterests(user, change, now = Date.now()) {
  if (user.role !== 'customer' || user.tenant || (change && change.accountId !== String(user._id))) {
    throw new ForbiddenError('Shop interests belong to your marketplace account.');
  }
  const scope = { _id: user._id, role: 'customer', tenant: null, status: 'active' };
  const projection = { shopInterestSync: 1 };
  const options = { projection, returnDocument: 'after' };
  let row;
  if (change?.action === 'enable') {
    row = await User.collection.findOneAndUpdate({ ...scope, 'shopInterestSync.generation': { $exists: false } }, {
      $set: { shopInterestSync: {
        generation: randomUUID(), consentedAt: now, consentNoticeVersion: CONSENT_NOTICE_VERSION,
        events: recentEvents(change.events, now),
      } },
    }, options);
  } else if (change?.action === 'disable') {
    row = await User.collection.findOneAndUpdate(scope, { $unset: { shopInterestSync: '' } }, options);
  } else if (change) {
    const { action, generation } = change;
    if (!['record', 'clear-searches'].includes(action) || typeof generation !== 'string' || !/^[a-f0-9-]{36}$/.test(generation)) {
      throw new ValidationError('Invalid Shop interest change.');
    }
    const event = action === 'record' ? normalizeEvent(change.event, now) : null;
    if (action === 'record' && !event) throw new ValidationError('Invalid Shop interest event.');
    const remove = event
      ? { $and: [{ $eq: ['$$entry.source', event.source] }, { $eq: ['$$entry.keys', { $literal: event.keys }] }] }
      : { $eq: ['$$entry.source', 'search'] };
    const kept = { $filter: {
      input: { $ifNull: ['$shopInterestSync.events', []] }, as: 'entry',
      cond: { $and: [{ $gt: ['$$entry.timestamp', now - WINDOW_MS] }, { $not: [remove] }] },
    } };
    row = await User.collection.findOneAndUpdate({ ...scope, 'shopInterestSync.generation': generation }, [
      { $set: { 'shopInterestSync.events': { $slice: [event ? { $concatArrays: [{ $literal: [event] }, kept] } : kept, MAX_EVENTS] } } },
    ], options);
  }
  row ??= await User.collection.findOne(scope, { projection });
  const profile = row?.shopInterestSync;
  if (Array.isArray(profile?.events) && profile.events.some(event => event?.timestamp <= now - WINDOW_MS)) {
    await User.collection.updateOne({ ...scope, 'shopInterestSync.generation': profile.generation }, expiryUpdate(now));
  }
  return {
    accountId: String(user._id), generation: profile?.generation ?? null,
    consentedAt: profile?.consentedAt ?? null, consentNoticeVersion: profile?.consentNoticeVersion ?? null,
    events: recentEvents(profile?.events, now),
  };
}

function expiryUpdate(now) {
  return { $pull: { 'shopInterestSync.events': { timestamp: { $lte: now - WINDOW_MS } } } };
}

async function pruneExpiredShopInterests({ apply = false, now = Date.now() } = {}) {
  const filter = { 'shopInterestSync.events.timestamp': { $lte: now - WINDOW_MS } };
  if (!apply) return { accountsWithExpiredEvents: await User.collection.countDocuments(filter) };
  const result = await User.collection.updateMany(filter, expiryUpdate(now));
  return { accountsWithExpiredEvents: result.matchedCount, accountsPruned: result.modifiedCount };
}

module.exports = { accountShopInterests, pruneExpiredShopInterests };
