/**
 * create-icepiece-tenant.js
 *
 * Creates the "icepiece" tenant — the user's own luxury watch brand (Fashion
 * Retail) — and issues the website API key its separate site
 * (~/Documents/watch-store) uses. User decision 2026-12-07: create it in
 * PRODUCTION.
 *
 *   - status approved, plan pro, subscriptionStatus active, no billingProvider
 *     → website API (pro+) available; billing jobs ignore it
 *   - revenueModel commission at 0% → own brand, the platform takes nothing
 *   - no users: the owner login is added later from super-admin (the user sets
 *     their own password through the invite email)
 *   - API key scopes storefront:read + checkout:write, 365 days. The secret is
 *     written ONLY to KEY_OUT (the site's .env.local), never printed.
 *
 *   node scripts/create-icepiece-tenant.js                        # dry run
 *   APPLY=1 KEY_OUT=/path/.env.local node scripts/create-icepiece-tenant.js
 */
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const fs = require('fs');
const mongoose = require('mongoose');
const Tenant = require('../models/Tenant');
const ApiKey = require('../models/ApiKey');
const { issueKey } = require('../services/apiKey.service');

const SLUG = 'icepiece';

async function main() {
  const apply = process.env.APPLY === '1';
  const keyOut = process.env.KEY_OUT;
  if (apply && !keyOut) throw new Error('KEY_OUT (path of the site .env.local) is required with APPLY=1');
  await mongoose.connect(process.env.MONGODB_URI || process.env.MONGO_URI);
  console.log(`${apply ? 'APPLY' : 'DRY RUN'} — db ${mongoose.connection.db.databaseName}`);

  let tenant = await Tenant.findOne({ slug: SLUG });
  console.log(tenant ? `tenant exists ${tenant._id}` : `tenant NEW: icepiece (${SLUG})`);
  if (!apply) return mongoose.disconnect();

  if (!tenant) {
    tenant = await Tenant.create({
      name: 'icepiece', slug: SLUG, businessType: 'Fashion Retail', industries: ['fashion'],
      status: 'approved', approvedAt: new Date(), plan: 'pro', subscriptionStatus: 'active',
      revenueModel: 'commission', commissionPercentage: 0, markupPercentage: 0, platformMarkupPercentage: 0,
      defaultCurrency: 'NGN', country: 'Nigeria', enforceAgeVerification: false,
      notes: 'Own luxury watch brand; sells on its own website via /api/integrations/v1. scripts/create-icepiece-tenant.js',
    });
    console.log(`created tenant ${tenant._id}`);
  }

  const active = await ApiKey.countDocuments({ tenant: tenant._id, revokedAt: null, expiresAt: { $gt: new Date() } });
  if (active) { console.log(`${active} active key(s) already exist — not issuing another`); return mongoose.disconnect(); }
  const actor = await mongoose.connection.db.collection('users').findOne({ role: 'super_admin' }, { projection: { _id: 1 } });
  if (!actor) throw new Error('No super_admin user to record as the key creator');
  const { secret, key } = await issueKey(tenant, actor._id,
    { name: 'Watch website', scopes: ['storefront:read', 'checkout:write'], expiresInDays: 365 });
  const lines = fs.existsSync(keyOut) ? fs.readFileSync(keyOut, 'utf8').split('\n') : [];
  const set = (k, v) => { const i = lines.findIndex(l => l.startsWith(`${k}=`)); i >= 0 ? (lines[i] = `${k}=${v}`) : lines.push(`${k}=${v}`); };
  set('ARCETRIX_API_KEY', secret);
  fs.writeFileSync(keyOut, lines.filter((l, i) => l || i < lines.length - 1).join('\n') + '\n', { mode: 0o600 });
  console.log(`issued key ${key.prefix}… (expires ${key.expiresAt.toISOString().slice(0, 10)}) → written to KEY_OUT`);
  await mongoose.disconnect();
}

main().catch(err => { console.error(err.message); process.exit(1); });
