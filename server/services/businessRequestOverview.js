'use strict';

const BusinessRequest = require('../models/BusinessRequest');
const User = require('../models/User');
const { verifiedPurchases } = require('./businessAccountPurchases');
const { dashboardActions } = require('./businessDashboardActions');
const { deliveryStatuses, activeRequestStatuses } = require('./businessRequest.service');

const activeOrderStatuses = [
  'partially_paid', 'payment_confirmed', 'procurement_in_progress', ...deliveryStatuses,
];

async function recentDeliveries(organization) {
  const rows = await BusinessRequest.find({
    organization, status: { $in: deliveryStatuses }, isTemplate: { $ne: true },
  }).select('_id title status deliveryDate updatedAt')
    .sort({ updatedAt: -1, _id: -1 }).limit(3).lean();
  return rows.map(({ _id, title, status, deliveryDate, updatedAt }) => ({ _id, title, status, deliveryDate, updatedAt }));
}

async function businessOverview(organization, accountManagerId) {
  const scope = organization ? { organization } : { status: { $ne: 'draft' } };
  const [counts, purchases, savedLists, accountManager, actions, deliveries] = await Promise.all([
    BusinessRequest.aggregate([
      { $match: { ...scope, isTemplate: { $ne: true } } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    verifiedPurchases(organization),
    organization ? BusinessRequest.countDocuments({ organization, isTemplate: true }) : 0,
    accountManagerId ? User.findOne({
      _id: accountManagerId, role: { $in: ['admin', 'super_admin'] }, tenant: null, status: 'active',
    }).select('firstName lastName -_id').lean() : null,
    organization ? dashboardActions(organization) : undefined,
    organization ? recentDeliveries(organization) : undefined,
  ]);
  const requestCounts = Object.fromEntries(counts.map(({ _id, count }) => [_id, count]));
  return {
    requestCounts,
    savedLists,
    accountManager,
    actions,
    deliveries: organization ? {
      total: deliveryStatuses.reduce((total, status) => total + (requestCounts[status] || 0), 0),
      items: deliveries,
    } : undefined,
    activeRequests: activeRequestStatuses.reduce((total, status) => total + (requestCounts[status] || 0), 0),
    orders: {
      active: activeOrderStatuses.reduce((total, status) => total + (requestCounts[status] || 0), 0),
      completed: purchases.completedOrders,
      totalPurchases: purchases.netCompletedSpend,
    },
  };
}

module.exports = { businessOverview, recentDeliveries };
