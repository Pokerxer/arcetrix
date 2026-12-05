// Take the difference between cumulative allocations so the last unit
// absorbs any remaining rounding and a full allocation equals the snapshot.
function allocatedMinor(amount, quantity, before, after) {
  if (!(quantity > 0)) return 0;
  return Math.round(amount * after / quantity) - Math.round(amount * before / quantity);
}

module.exports = { allocatedMinor };
