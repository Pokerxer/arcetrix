#!/usr/bin/env node
'use strict';
// One-shot pickup expiry sweep: node scripts/pickup-expire.js
// Requires PICKUP_FEATURE_ENABLED=true and an explicit PICKUP_EXPIRY_MONGO_URI
// (never falls back to the app's MONGO_URI, so it cannot hit prod by accident).
const mongoose = require('mongoose');
const { runExpiry } = require('../services/pickup/expiry');

(async () => {
  if (process.env.PICKUP_FEATURE_ENABLED !== 'true') {
    console.log('[pickup-expire] PICKUP_FEATURE_ENABLED is not true — nothing to do.');
    return;
  }
  const uri = process.env.PICKUP_EXPIRY_MONGO_URI;
  if (!uri) throw new Error('Set PICKUP_EXPIRY_MONGO_URI explicitly.');
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  try {
    console.log('[pickup-expire]', JSON.stringify(await runExpiry()));
  } finally {
    await mongoose.disconnect();
  }
})().catch((err) => { console.error('[pickup-expire] failed:', err.message); process.exitCode = 1; });
