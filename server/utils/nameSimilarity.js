'use strict';
// Name-match score (0–100): does a tenant's new listing name identify the same
// product? (spec RESUME-2026-11-17 tenant label, 2026-12-07.)
// Mirrored in client/apps/admin/src/utils/name-similarity.ts — keep identical.
//
// Words are split into three kinds:
//   filler      ("my", "the", "&")  — ignored;
//   descriptor  (sizes, grades, spirit types, "special") — must match EXACTLY
//               and weigh little: a shared "70cl" or "VSOP" never makes a match;
//   identity    (everything else — brand and product words) — matched fuzzily
//               (typo / nickname / abbreviation), weight 1.
// A name with no identity word matching the product scores 0. Otherwise the
// score is the weighted mean of each word's best match.

const MIN_TENANT_LABEL_SCORE = 40;
const WORD_CUTOFF = 0.7;        // weaker fuzzy matches count as no match
const DESCRIPTOR_WEIGHT = 0.3;

const FILLERS = new Set(['the', 'my', 'our', 'your', 'and', 'of', 'de', 'du', 'la', 'le', 'by', 'a', 'an', 'n']);
const DESCRIPTORS = new Set([
  // grades / age
  'vs', 'vsop', 'xo', 'xxo', 'napoleon', 'year', 'years', 'yr', 'yrs', 'yo', 'old', 'aged', 'age',
  // drink types
  'whisky', 'whiskey', 'scotch', 'bourbon', 'vodka', 'gin', 'rum', 'tequila', 'mezcal', 'cognac', 'brandy',
  'liqueur', 'wine', 'red', 'white', 'rose', 'sparkling', 'champagne', 'prosecco', 'beer', 'lager', 'stout',
  'cider', 'single', 'malt', 'blended', 'dry', 'sweet', 'brut',
  // packaging / size words
  'bottle', 'bottles', 'can', 'cans', 'pack', 'case', 'carton', 'crate', 'magnum', 'ml', 'cl', 'l', 'ltr', 'litre', 'liter', 'oz',
  // marketing
  'special', 'reserve', 'edition', 'limited', 'original', 'classic', 'premium', 'select', 'extra', 'fine', 'label',
]);
const SIZE_RE = /^(x?\d+(\.\d+)?(ml|cl|l|ltr|ltrs|litre|litres|liter|liters|oz|yo|yr|yrs|y|pk|pack|x)?|\d+x)$/;

function normalise(s) {
  return String(s ?? '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[.'’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}
const words = (s) => normalise(s).split(' ').filter((w) => w && !FILLERS.has(w));
const isDescriptor = (w) => DESCRIPTORS.has(w) || SIZE_RE.test(w);

function levenshtein(a, b) {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

function commonPrefix(a, b) {
  let n = 0;
  while (n < a.length && n < b.length && a[n] === b[n]) n++;
  return n;
}

/** Fuzzy similarity of two identity words, 0 below the cutoff. */
function identitySimilarity(w, p) {
  let s = 1 - levenshtein(w, p) / Math.max(w.length, p.length);
  if (w.length >= 3 && p.startsWith(w)) s = Math.max(s, 0.9);            // abbreviation: "henn"
  const lcp = commonPrefix(w, p);
  if (lcp >= 4) s = Math.max(s, lcp / w.length);                          // nickname: "henny"
  return s >= WORD_CUTOFF ? s : 0;
}

/** candidates: product name, brand name, nameAliases, submittedName (strings). */
function nameMatchScore(newName, candidates) {
  const pool = [...new Set((candidates || []).filter((c) => typeof c === 'string').flatMap(words))];
  const target = words(newName);
  if (!target.length || !pool.length) return 0;
  let poolIdentity = pool.filter((w) => !isDescriptor(w));
  // A product named only in generic words ("Red Wine 75cl"): match on those.
  const generic = poolIdentity.length === 0;
  if (generic) poolIdentity = pool;
  const poolSet = new Set(pool);

  let sum = 0, weight = 0, identityHit = false;
  for (const w of target) {
    if (isDescriptor(w) && !generic) {
      sum += (poolSet.has(w) ? 1 : 0) * DESCRIPTOR_WEIGHT;
      weight += DESCRIPTOR_WEIGHT;
    } else {
      const best = Math.max(...poolIdentity.map((p) => identitySimilarity(w, p)));
      if (best > 0) identityHit = true;
      sum += best;
      weight += 1;
    }
  }
  if (!identityHit) return 0;
  return Math.round((sum / weight) * 100);
}

module.exports = { nameMatchScore, normalise, MIN_TENANT_LABEL_SCORE };
