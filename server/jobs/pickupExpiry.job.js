// server/jobs/pickupExpiry.job.js
// Inspect & Pay at Pickup expiry sweep (security review H2). Runs every
// 5 minutes on the app's own Mongo connection, started by server.js inside the
// ENABLE_CRON / production block like every other job. Each tick re-checks
// PICKUP_FEATURE_ENABLED === 'true' (flag off → no-op, nothing written).
// The manual one-shot is scripts/pickup-expire.js (explicit URI only).
const cron = require('node-cron');
const { runExpiry } = require('../services/pickup/expiry');

let running = false;

/** One guarded tick. Deps injected for tests: { run, env }. */
async function tickPickupExpiry(deps = {}) {
  const env = deps.env || process.env;
  if (env.PICKUP_FEATURE_ENABLED !== 'true') return { skipped: 'flag_off' };
  if (running) return { skipped: 'already_running' };
  running = true;
  try {
    return await (deps.run || runExpiry)();
  } finally {
    running = false;
  }
}

function startPickupExpiryCron() {
  cron.schedule('*/5 * * * *', () => {
    tickPickupExpiry().catch((e) => console.error('pickup expiry cron error:', e.message));
  });
}

module.exports = { tickPickupExpiry, startPickupExpiryCron };
