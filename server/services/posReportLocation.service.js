// Optional ?warehouse= on POS reports: narrows a report to one location
// (Shops & Locations → Sales tab). Attribution is by the ORDER's immutable
// `posWarehouse` only: one till session can hold sales stamped at different
// locations (seen in live data), so filtering sessions by their `warehouse`
// would drop such sales from every location. Orders with no posWarehouse
// (sold before locations were stamped) belong to no location and are not
// counted. Register access is still decided by shopFilter — this only narrows.
const mongoose = require('mongoose');
const { ValidationError } = require('../utils/errors');

function reportLocationFilter(req) {
  const value = req.query?.warehouse;
  if (value === undefined || value === '') return { applied: false, orders: {} };
  if (typeof value !== 'string' || !/^[a-f\d]{24}$/i.test(value)) throw new ValidationError('Invalid location.');
  return { applied: true, orders: { posWarehouse: new mongoose.Types.ObjectId(value) } };
}

/** Sessions a location's sales came from (not every session in the range). */
function locationSessionCount(orders) {
  return new Set(orders.map(order => String(order.posSessionId))).size;
}

module.exports = { reportLocationFilter, locationSessionCount };
