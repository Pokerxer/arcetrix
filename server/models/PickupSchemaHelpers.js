'use strict';
// Shared schema helpers for the Pickup* models (Inspect & Pay at Pickup).
// Money is integer kobo everywhere (D3).

const kobo = (required = false) => ({
  type: Number,
  required,
  validate: {
    validator: (v) => v === null || v === undefined || (Number.isSafeInteger(v) && v >= 0),
    message: 'Amounts must be whole kobo (non-negative integers)',
  },
});

const nullableKobo = () => ({ ...kobo(false), default: null });

// Append-only collections: block every update/delete path Mongoose exposes.
function appendOnly(schema, name) {
  const refuse = function () {
    throw new Error(`${name} is append-only`);
  };
  for (const op of [
    'updateOne', 'updateMany', 'findOneAndUpdate', 'replaceOne',
    'findOneAndReplace', 'deleteOne', 'deleteMany', 'findOneAndDelete',
  ]) schema.pre(op, refuse);
  schema.pre('save', function () {
    if (!this.isNew) throw new Error(`${name} is append-only`);
  });
}

module.exports = { kobo, nullableKobo, appendOnly };
