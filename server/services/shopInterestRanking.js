const { Types } = require('mongoose');

const SHOP_INTEREST_HEADER = 'x-shop-interests';
const MAX_HEADER_LENGTH = 1024;
const MAX_INTERESTS = 20;
const MAX_INTEREST_WEIGHT = 36;
const INTEREST_FIELDS = {
  type: { field: 'type', weight: 2 },
  subtype: { field: 'subType', weight: 7 },
  category: { field: 'category', weight: 6, reference: true },
  subcategory: { field: 'subCategory', weight: 12, reference: true },
  brand: { field: 'brand', weight: 5, reference: true },
};

function parseShopInterests(header) {
  if (typeof header !== 'string' || header.length > MAX_HEADER_LENGTH) return [];
  let entries;
  try {
    entries = JSON.parse(header);
  } catch {
    return [];
  }
  if (!Array.isArray(entries)) return [];

  const interests = [];
  const seen = new Set();
  for (const entry of entries.slice(0, MAX_INTERESTS)) {
    const [key, strength] = Array.isArray(entry) && entry.length === 2 ? entry : [entry, undefined];
    if (typeof key !== 'string' || (Array.isArray(entry) && (!Number.isInteger(strength) || strength < 1))) continue;
    const match = /^(type|subtype|category|subcategory|brand):([a-z0-9][a-z0-9_-]{0,79})$/i.exec(key);
    if (!match) continue;
    const [, kind, value] = match;
    const token = `${kind.toLowerCase()}:${value.toLowerCase()}`;
    if (seen.has(token)) continue;
    seen.add(token);
    interests.push({
      kind: kind.toLowerCase(),
      value: value.toLowerCase(),
      strength: strength === undefined ? undefined : Math.min(strength, MAX_INTEREST_WEIGHT),
    });
  }
  return interests;
}

function buildShopInterestScore(interests) {
  return {
    $add: interests.map(({ kind, value, strength }, index) => {
      const { field, weight, reference } = INTEREST_FIELDS[kind];
      const matchId = reference && /^[a-f0-9]{24}$/.test(value);
      const path = reference ? `${field}.${matchId ? '_id' : 'slug'}` : field;
      const expected = matchId ? new Types.ObjectId(value) : value;
      // Product subtypes include display strings such as “Single Malt”.
      let actual = `$${path}`;
      if (kind === 'subtype') {
        const text = { $convert: { input: actual, to: 'string', onNull: '', onError: '' } };
        const lower = { $toLower: { $trim: { input: text } } };
        const spaces = { $replaceAll: { input: lower, find: ' ', replacement: '_' } };
        actual = { $replaceAll: { input: spaces, find: '-', replacement: '_' } };
      }
      const affinity = strength ?? (MAX_INTERESTS * 2 - index);
      return { $cond: [{ $eq: [actual, expected] }, weight * affinity, 0] };
    }),
  };
}

module.exports = { SHOP_INTEREST_HEADER, parseShopInterests, buildShopInterestScore };
