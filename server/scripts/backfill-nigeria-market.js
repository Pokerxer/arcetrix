#!/usr/bin/env node
'use strict';
/**
 * Reversible backfill: record that existing Nigerian tenants trade under market NG@1.
 * Touches ONLY Tenant.marketAssignment. Never touches orders, balances, stock or reports.
 *
 *   node scripts/backfill-nigeria-market.js --uri=mongodb://localhost:27017/db            # dry run (default)
 *   node scripts/backfill-nigeria-market.js --uri=... --apply                              # write + audit log
 *   node scripts/backfill-nigeria-market.js --uri=... --revert                             # undo only what this tag wrote
 *
 * Safety: requires an explicit --uri (never reads .env — local .env points at production).
 * Refuses Atlas (mongodb+srv / *.mongodb.net) hosts unless --production-approved is also passed.
 */
const SOURCE = 'backfill-nigeria-market-2026-12-16';
const NIGERIA_NAMES = new Set(['nigeria', 'ng', '']);

function isNigerian(tenant) {
  const c = String(tenant.country ?? '').trim().toLowerCase();
  const a = String(tenant.address?.country ?? '').trim().toLowerCase();
  return NIGERIA_NAMES.has(c) && NIGERIA_NAMES.has(a);
}

/** Pure planner: which tenants get NG@1, which need a human, which are already assigned. */
function planBackfill(tenants) {
  const plan = { assign: [], skipAssigned: [], needsReview: [] };
  for (const t of tenants) {
    if (t.marketAssignment?.marketId) plan.skipAssigned.push(t._id);
    else if (isNigerian(t)) plan.assign.push(t._id);
    else plan.needsReview.push({ _id: t._id, country: t.country, addressCountry: t.address?.country });
  }
  return plan;
}

/** Pure planner for revert: only rows this script wrote. */
function planRevert(tenants) {
  return tenants.filter((t) => t.marketAssignment?.source === SOURCE).map((t) => t._id);
}

function parseArgs(argv) {
  const args = Object.fromEntries(argv.map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? true]; }));
  return { uri: args.uri, apply: !!args.apply, revert: !!args.revert, productionApproved: !!args['production-approved'] };
}

function assertSafeUri(uri, productionApproved) {
  if (!uri || typeof uri !== 'string') throw new Error('--uri=<mongodb uri> is required (this script never reads .env)');
  if ((/^mongodb\+srv:/.test(uri) || /mongodb\.net/.test(uri)) && !productionApproved)
    throw new Error('Refusing Atlas/production URI without --production-approved');
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  assertSafeUri(opts.uri, opts.productionApproved);
  if (opts.apply && opts.revert) throw new Error('Choose --apply or --revert, not both');
  const mongoose = require('mongoose');
  await mongoose.connect(opts.uri);
  const tenants = mongoose.connection.collection('tenants');
  const audit = mongoose.connection.collection('auditlogs');
  const docs = await tenants.find({}, { projection: { country: 1, 'address.country': 1, marketAssignment: 1 } }).toArray();
  const now = new Date();

  if (opts.revert) {
    const ids = planRevert(docs);
    console.log(JSON.stringify({ mode: 'revert', count: ids.length }));
    if (ids.length) {
      await tenants.updateMany({ _id: { $in: ids }, 'marketAssignment.source': SOURCE }, { $unset: { marketAssignment: '' } });
      await audit.insertMany(ids.map((id) => ({ actorRole: 'system', action: 'TENANT_MARKET_BACKFILL_REVERT', actionCategory: 'bulk', targetType: 'Tenant', targetId: id, targetTenantId: id, justification: SOURCE, result: 'success', timestamp: now })));
    }
  } else {
    const plan = planBackfill(docs);
    console.log(JSON.stringify({ mode: opts.apply ? 'apply' : 'dry-run', assign: plan.assign.length, alreadyAssigned: plan.skipAssigned.length, needsReview: plan.needsReview }, null, 2));
    if (opts.apply && plan.assign.length) {
      const value = { marketId: 'NG', version: 1, source: SOURCE, assignedAt: now };
      // Guard in the filter too, so a concurrent assignment is never overwritten.
      await tenants.updateMany({ _id: { $in: plan.assign }, 'marketAssignment.marketId': { $exists: false } }, { $set: { marketAssignment: value } });
      await audit.insertMany(plan.assign.map((id) => ({ actorRole: 'system', action: 'TENANT_MARKET_BACKFILL', actionCategory: 'bulk', targetType: 'Tenant', targetId: id, targetTenantId: id, justification: SOURCE, changes: { before: null, after: value }, result: 'success', timestamp: now })));
    }
  }
  await mongoose.disconnect();
}

if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1); });
module.exports = { planBackfill, planRevert, assertSafeUri, parseArgs, SOURCE };
