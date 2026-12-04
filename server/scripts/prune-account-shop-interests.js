const mongoose = require('mongoose');
const { pruneExpiredShopInterests } = require('../services/accountShopInterests');

async function run() {
  if (!process.env.MONGODB_URI) throw new Error('Set MONGODB_URI for the intended environment');
  const apply = process.argv.includes('--apply');
  try {
    await mongoose.connect(process.env.MONGODB_URI, { autoCreate: false, autoIndex: false });
    console.log(JSON.stringify({ apply, ...await pruneExpiredShopInterests({ apply }) }));
  } finally {
    await mongoose.disconnect();
  }
}

run().catch(error => {
  console.error('Shop interest retention sweep failed', error.name);
  process.exitCode = 1;
});
