/**
 * Backfill Banner.priorityWeight from the `priority` enum.
 *
 * Why: placement reads sort campaigns by priorityWeight (numeric), but
 * documents saved before the field existed carry none — a missing weight
 * sorts below every present one, silently demoting legacy campaigns
 * regardless of their real priority.
 *
 * Usage:
 *   node scripts/backfill-banner-priority-weight.js --dry   # report only
 *   node scripts/backfill-banner-priority-weight.js         # write + report
 *
 * Included by the Mongo-gated tests: run() reuses an open mongoose
 * connection instead of reading MONGODB_URI.
 */
require('dotenv').config();
const mongoose = require('mongoose');

const Banner = require('../models/Banner');

const PRIORITY_WEIGHTS = { low: 1, medium: 2, high: 3, urgent: 4 };

const weightSwitch = {
  $switch: {
    branches: Object.entries(PRIORITY_WEIGHTS).map(([priority, weight]) => ({
      case: { $eq: ['$priority', priority] },
      then: weight,
    })),
    default: 2,
  },
};

// Counting and updating share one filter so `modified` cannot exceed
// `stale`: pipeline updates rewrite every matched document, so matching
// all documents would report healthy banners as "updated" on re-runs.
const staleFilter = { $expr: { $ne: ['$priorityWeight', weightSwitch] } };

async function run({ dry = false } = {}) {
  const standalone = mongoose.connection.readyState !== 1;
  if (standalone) {
    const uri = process.env.MONGODB_URI;
    if (!uri) throw new Error('MONGODB_URI is not defined in environment variables');
    await mongoose.connect(uri);
  }
  try {
    const staleAgg = await Banner.aggregate([
      { $match: staleFilter },
      { $count: 'stale' },
    ]);
    const stale = staleAgg[0]?.stale ?? 0;
    if (dry) return { stale, modified: 0 };
    const result = await Banner.updateMany(staleFilter, [{ $set: { priorityWeight: weightSwitch } }], { updatePipeline: true });
    return { stale, modified: result.modifiedCount };
  } finally {
    if (standalone) await mongoose.disconnect();
  }
}

if (require.main === module) {
  const dry = process.argv.includes('--dry');
  run({ dry })
    .then(({ stale, modified }) => {
      console.log(`priorityWeight: ${stale} stale document(s)${dry ? ' (dry run, nothing written)' : `, ${modified} updated`}`);
      process.exit(0);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}

module.exports = { run, PRIORITY_WEIGHTS };
