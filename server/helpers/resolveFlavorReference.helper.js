const mongoose = require('mongoose');
const Flavor = require('../models/Flavor');
const getFlavorColor = require('./getFlavorColor.helper');

async function resolveFlavorReferences(flavors) {
  const ids = [];
  const values = new Set();
  for (const flavor of flavors) {
    if (mongoose.isObjectIdOrHexString(flavor)) ids.push(flavor);
    else if (typeof flavor === 'string' && flavor.trim()) values.add(flavor.trim().toLowerCase());
  }
  if (!ids.length && !values.size) return [];

  const existing = await Flavor.find({ $or: [{ _id: { $in: ids } }, { value: { $in: [...values] } }] });
  const existingValues = new Set(existing.map(flavor => flavor.value));
  const flavorIds = existing.map(flavor => flavor._id);
  for (const value of values) {
    if (existingValues.has(value)) continue;
    const flavor = await Flavor.findOneAndUpdate(
      { value },
      {
        $setOnInsert: {
          name: value.charAt(0).toUpperCase() + value.slice(1),
          value,
          color: getFlavorColor(value),
          status: 'active',
        },
      },
      { upsert: true, new: true, runValidators: true }
    );
    flavorIds.push(flavor._id);
  }
  return flavorIds;
}

module.exports = resolveFlavorReferences;
