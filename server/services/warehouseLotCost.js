// services/warehouseLotCost.js
// This warehouse's unit cost for one line: the open lots' recorded unit cost,
// weighted by units still on hand. Lots with no cost are counted separately so
// callers can say "N units have no recorded cost" instead of averaging in zero.
const positive = value => Number.isFinite(Number(value)) && Number(value) > 0;
const round2 = value => Math.round(value * 100) / 100;

/** Weighted average unit cost of the lots still holding stock. */
function openLotCost(batches) {
  let units = 0;
  let value = 0;
  let uncostedUnits = 0;
  for (const batch of batches) {
    const quantity = Number(batch.quantity) || 0;
    if (quantity <= 0) continue;
    if (positive(batch.unitCost)) {
      units += quantity;
      value += quantity * Number(batch.unitCost);
    } else uncostedUnits += quantity;
  }
  return {
    averageCost: units > 0 ? round2(value / units) : null,
    costedUnits: units,
    uncostedUnits,
  };
}

module.exports = { openLotCost };
