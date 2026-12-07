// services/returnedLotCost.helpers.js
//
// Pure checks behind scripts/repair-returned-transfer-lot-costs.js (2026-12-07).
// A returned transfer must not keep its price in any WarehouseBatch lot (user
// decision). Lots that predate the removedUnitCost fix are judged here, one
// provable rule each; anything that fails a rule stays "review" with a reason.
const { unblendedUnitCost } = require('./batch.service');

const INBOUND = new Set(['received', 'transfer_in', 'adjustment_in', 'return']);
const time = value => new Date(value).getTime();

/**
 * Rule A — the return emptied the lot, so its price no longer weighs anything.
 * A lot created by the returned transfer's receipt, holding nothing else, that
 * the return took back to 0 units: the next priced arrival merged into an
 * empty lot, and mergedUnitCost(0, …) takes the incoming price outright. The
 * lot's current cost is then already free of the returned transfer.
 *
 * @param {object} p
 * @param {{createdAt:Date}} p.lot
 * @param {Date} p.arrivedAt   receipt time of the returned transfer
 * @param {Date} p.returnedAt  time the line was returned
 * @param {number} p.receivedQty
 * @param {number} p.returnedQty
 * @param {Date[]} p.otherLotsCreatedAt  other lots at this warehouse for the line
 * @param {Array<{type:string, createdAt:Date, unitCost?:number, ownTransfer?:boolean}>} p.movements
 *   InventoryMovements at this warehouse for the line; ownTransfer marks the
 *   returned transfer's own arrival and return.
 * @returns {{ok:true}|{ok:false, why:string}}
 */
function emptiedByReturn({ lot, arrivedAt, returnedAt, receivedQty, returnedQty, otherLotsCreatedAt = [], movements = [] }) {
  const arrived = time(arrivedAt);
  const returned = time(returnedAt);
  if (!(returnedQty > 0) || returnedQty !== receivedQty) {
    return { ok: false, why: `returned ${returnedQty} of ${receivedQty} received` };
  }
  if (Math.abs(time(lot.createdAt) - arrived) > 60_000) {
    return { ok: false, why: 'lot was not created by the returned transfer' };
  }
  if (otherLotsCreatedAt.some(createdAt => time(createdAt) <= returned)) {
    return { ok: false, why: 'another lot existed when the transfer was returned' };
  }
  const between = movements.filter(m => !m.ownTransfer && time(m.createdAt) >= arrived && time(m.createdAt) <= returned);
  if (between.length) return { ok: false, why: `${between.length} other movement(s) between arrival and return` };
  const unpriced = movements.filter(m => !m.ownTransfer && time(m.createdAt) > returned && INBOUND.has(m.type) && !(m.unitCost > 0));
  if (unpriced.length) return { ok: false, why: `${unpriced.length} unpriced arrival(s) after the return` };
  return { ok: true };
}

/**
 * A lot first created after the line's return never held the returned
 * transfer's units, so its cost cannot contain that transfer's price.
 */
function createdAfterReturn({ lot, returnedAt }) {
  return time(lot.createdAt) > time(returnedAt);
}

/**
 * Rule B — unblend at the return. The lot is the only one at the warehouse for
 * the line, it tracks warehouse stock exactly, and nothing has arrived since
 * the return, so its cost has not moved since then and its quantity at the
 * return is known (stock balance after the return + the returned units).
 * Taking the returned units back out at their landed cost is exactly what
 * stockTransferReturn now does (batch.service unblendedUnitCost).
 *
 * @returns {{ok:true, to:number}|{ok:false, why:string}}
 */
function unblendAtReturn({ lot, lotsAtWarehouse, stockQty, balanceAfterReturn, returnedAt, returnedQty, arrivalUnitCost, movements = [] }) {
  if (lotsAtWarehouse !== 1) return { ok: false, why: `${lotsAtWarehouse} lots at this warehouse for the line` };
  if (stockQty !== lot.quantity) return { ok: false, why: `lot holds ${lot.quantity} but stock is ${stockQty}` };
  if (!(arrivalUnitCost > 0)) return { ok: false, why: 'returned transfer has no landed cost' };
  if (!Number.isFinite(balanceAfterReturn)) return { ok: false, why: 'no stock balance recorded at the return' };
  const later = movements.filter(m => !m.ownTransfer && time(m.createdAt) > time(returnedAt) && INBOUND.has(m.type));
  if (later.length) return { ok: false, why: `${later.length} arrival(s) since the return` };
  const before = balanceAfterReturn + returnedQty;
  const to = unblendedUnitCost(before, lot.unitCost, returnedQty, arrivalUnitCost);
  if (to === Math.round((lot.unitCost || 0) * 100) / 100) return { ok: false, why: 'unblending leaves the cost unchanged' };
  return { ok: true, to };
}

module.exports = { createdAfterReturn, emptiedByReturn, unblendAtReturn };
