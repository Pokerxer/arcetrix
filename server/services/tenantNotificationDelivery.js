const Notification = require('../models/Notification');
const { allowedTypes, wantsInApp, wantsEmail } = require('./tenantNotificationRecipients');
const { sendInsightDigests } = require('./tenantNotificationEmail');
// `options.email` is set only by scheduled runs (product-insights job, expiry
// scan). Inbox page loads also sync stock alerts through here, and they must
// never send mail. Only notices this run INSERTED (new episodes, not
// refreshed ones) go into the digest, so re-runs never repeat an email.
async function deliverInsights(
  tenantId,
  drafts,
  recipients,
  now = new Date(),
  model = Notification,
  options = {},
) {
  let delivered = 0;
  const batch = [];
  const pairs = [];
  const fresh = new Map();
  const noteInsert = (pair) => {
    if (!pair || !wantsEmail(pair.recipient, pair.draft.type)) return;
    const key = String(pair.recipient._id);
    if (!fresh.has(key)) fresh.set(key, { recipient: pair.recipient, drafts: [] });
    fresh.get(key).drafts.push(pair.draft);
  };
  const flush = async () => {
    if (!batch.length) return;
    const operations = batch.splice(0);
    const opPairs = pairs.splice(0);
    const markUpserts = (result) => {
      const ids = result?.upsertedIds || result?.result?.upsertedIds;
      if (ids && typeof ids === 'object') for (const index of Object.keys(ids)) noteInsert(opPairs[Number(index)]);
    };
    if (typeof model.bulkWrite === 'function') {
      try {
        markUpserts(await model.bulkWrite(operations, { ordered: false }));
      } catch (error) {
        markUpserts(error.result);
        const failures = error.writeErrors || error.result?.getWriteErrors?.();
        const concerns =
          error.writeConcernErrors || error.result?.getWriteConcernErrors?.();
        if (
          !failures?.length ||
          concerns?.length ||
          error.writeConcernError ||
          failures.some((e) => e.code !== 11000)
        )
          throw error;
        await model.bulkWrite(
          failures.map((e) => ({
            updateOne: { ...operations[e.index].updateOne, upsert: false },
          })),
          { ordered: false },
        );
      }
    } else {
      // Small adapters can expose updateOne; production uses bounded bulk writes.
      for (const [index, { updateOne: op }] of operations.entries()) {
        try {
          const result = await model.updateOne(op.filter, op.update, { upsert: true });
          if (result?.upsertedCount > 0 || result?.upsertedId) noteInsert(opPairs[index]);
        } catch (error) {
          if (error.code !== 11000) throw error;
          await model.updateOne(op.filter, op.update, { upsert: false });
        }
      }
    }
    delivered += operations.length;
  };
  for (const draft of drafts)
    for (const recipient of recipients) {
      if (
        draft.purchaseOnly &&
        !['tenant_owner', 'tenant_admin'].includes(recipient.role)
      )
        continue;
      if (!allowedTypes(recipient).includes(draft.type)) continue;
      if (!wantsInApp(recipient, draft.type, draft.priority)) continue;
      const filter = {
        tenant: tenantId,
        recipient: recipient._id,
        dedupKey: draft.identity,
      };
      const update = {
        $set: {
          title: draft.title,
          message: draft.message,
          priority: draft.priority,
          ...(draft.actionUrl
            ? { actionUrl: draft.actionUrl, actionLabel: draft.actionLabel }
            : {}),
          ...(draft.forecastValidUntil
            ? { forecastValidUntil: draft.forecastValidUntil }
            : {}),
          metadata: { ...draft.metadata, lastObservedAt: now },
        },
        $setOnInsert: {
          ...filter,
          type: draft.type,
          subProduct: draft.subProduct,
          isRead: false,
          isArchived: false,
        },
      };
      batch.push({ updateOne: { filter, update, upsert: true } });
      pairs.push({ recipient, draft });
      if (batch.length === 500) await flush();
    }
  await flush();
  if (!options.email || !fresh.size) return { delivered, emailed: 0 };
  const { emailed } = await sendInsightDigests(tenantId, [...fresh.values()], options);
  return { delivered, emailed };
}
async function resolveStockEpisodes(
  tenantId,
  activeKeys,
  unknownProducts,
  now = new Date(),
  model = Notification,
  recipientId,
) {
  return model.updateMany(
    {
      tenant: tenantId,
      ...(recipientId ? { recipient: recipientId } : {}),
      type: 'low_stock_alert',
      isArchived: false,
      dedupKey: { $type: 'string', $nin: activeKeys },
      subProduct: { $nin: unknownProducts },
      $or: [
        { 'metadata.lastObservedAt': { $lte: now } },
        { 'metadata.lastObservedAt': { $exists: false } },
      ],
      $and: [
        {
          $or: [
            { forecastValidUntil: null },
            { forecastValidUntil: { $lte: now } },
          ],
        },
      ],
    },
    { $set: { isArchived: true, archivedAt: now }, $unset: { dedupKey: 1 } },
  );
}
module.exports = { deliverInsights, resolveStockEpisodes };
