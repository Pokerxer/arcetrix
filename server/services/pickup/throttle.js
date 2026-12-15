'use strict';
// Shared-store counters for pickup (security review L1 + M3). In-memory
// counters are not safe on serverless (each instance counts on its own), so:
//   - hit(id, windowMs): ONE atomic upsert that resets the fixed window when
//     it has passed and returns the count AFTER this hit (no read-then-write).
//   - limiterStore(scope): express-rate-limit store = the existing Redis store
//     when Redis is configured, else MongoRateLimitStore (same collection as
//     the POS lookup counters, `rl:<scope>:<sha256>` ids, TTL-cleaned).
const crypto = require('node:crypto');
const PickupLookupThrottle = require('../../models/PickupLookupThrottle');
const { sharedStore } = require('../../middleware/redisRateLimitStore');

const coll = () => PickupLookupThrottle.collection;
const unwrap = (r) => (r && typeof r === 'object' && 'ok' in r && 'value' in r ? r.value : r);

/** Atomic fixed-window counter. → { count, windowStart } after this hit. */
async function hit(id, windowMs, now = new Date()) {
  const floor = new Date(+now - windowMs);
  const fresh = { $lte: [{ $ifNull: ['$windowStart', null] }, floor] }; // null < any date → new window
  const update = [{ $set: {
    count: { $cond: [fresh, 1, { $add: [{ $ifNull: ['$count', 0] }, 1] }] },
    windowStart: { $cond: [fresh, now, '$windowStart'] },
    expiresAt: { $cond: [fresh, new Date(+now + 2 * windowMs), { $add: ['$windowStart', 2 * windowMs] }] },
    lockedUntil: { $ifNull: ['$lockedUntil', null] },
  } }];
  for (let i = 0; ; i += 1) {
    try {
      const doc = unwrap(await coll().findOneAndUpdate({ _id: id }, update, { upsert: true, returnDocument: 'after' }));
      return { count: doc.count, windowStart: doc.windowStart };
    } catch (err) {
      if (err?.code !== 11000 || i >= 2) throw err; // two first-hits raced on the upsert — retry
    }
  }
}

class MongoRateLimitStore {
  constructor(scope) { this.scope = scope; this.localKeys = false; this.prefix = `rl:${scope}:`; }
  init(options) { this.windowMs = options.windowMs; }
  id(key) { return this.prefix + crypto.createHash('sha256').update(String(key)).digest('hex').slice(0, 40); }
  async increment(key) {
    const { count, windowStart } = await hit(this.id(key), this.windowMs);
    return { totalHits: count, resetTime: new Date(+new Date(windowStart) + this.windowMs) };
  }
  async decrement(key) { await coll().updateOne({ _id: this.id(key), count: { $gt: 0 } }, { $inc: { count: -1 } }); }
  async resetKey(key) { await coll().deleteOne({ _id: this.id(key) }); }
}

/** { store } for express-rate-limit — Redis when configured, else Mongo. Never in-memory. */
function limiterStore(scope) {
  const redis = sharedStore(scope);
  return redis.store ? redis : { store: new MongoRateLimitStore(scope) };
}

module.exports = { hit, MongoRateLimitStore, limiterStore };
