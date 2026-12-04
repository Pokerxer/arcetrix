/**
 * "I already have a list" — the pure half of the occasion planner's paste
 * mode. A party drinks list in Nigeria usually arrives as a WhatsApp message
 * from a caterer or family ("Hennessy VS x 6", "2 cartons Heineken",
 * "Coke 50"); this file turns that text into lines (name + quantity + unit +
 * size), ranks catalogue candidates for each line, and turns the chosen match
 * into the planner's own bottle-list rows. No prices ever leave this file:
 * `price` on a candidate is display-only in the review list.
 *
 * Tests: occasionListParse.test.cjs (same folder).
 */
import type { BottleListItem, BottleUnit } from './weddingBottleList';

export type ListUnit = 'bottle' | 'can' | 'carton' | 'case' | 'crate' | 'pack';
export type ParsedListLine = {
  /** The line as pasted (bullets and emoji included), for the review list. */
  raw: string;
  /** What to search for: the line without quantity, unit and size words. */
  name: string;
  /** null when the line gave no number — the review shows "1, check". */
  quantity: number | null;
  unit: ListUnit | null;
  /** Bottle size the line asked for, in ml ("75cl" → 750). */
  sizeMl?: number;
  /** The size as written ("75cl", "1L"), kept for unmatched lines. */
  sizeLabel?: string;
  /** Bottles per carton when the line states it ("24x33cl"). */
  packSize?: number;
};

/** Requests carry at most 20 lines (draft, wizard restore and the server's
 * list service all cap at 20), so the paste mode does too. */
export const MAX_LIST_LINES = 20;
const MAX_QUANTITY = 9999;

const UNIT_WORDS: Array<[RegExp, ListUnit]> = [
  [/^(?:bottles?|btls?|bts?|bottels?|pcs|pieces?|units?)$/, 'bottle'],
  [/^(?:cans?|tins?)$/, 'can'],
  [/^(?:cartons?|ctns?|cartoons?)$/, 'carton'],
  [/^(?:cases?)$/, 'case'],
  [/^(?:crates?)$/, 'crate'],
  [/^(?:packs?|pks?|pkts?|packets?|paks?)$/, 'pack'],
];
const unitOf = (word: string): ListUnit | null => UNIT_WORDS.find(([pattern]) => pattern.test(word.toLowerCase()))?.[1] ?? null;
const UNIT_ALT = '(?:bottles?|btls?|bts?|bottels?|pcs|pieces?|units?|cans?|tins?|cartons?|ctns?|cartoons?|cases?|crates?|packs?|pks?|pkts?|packets?|paks?)';

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, hundred: 100, dozen: 12,
};
const NUM = `(\\d{1,4}(?:,\\d{3})?|${Object.keys(NUMBER_WORDS).join('|')}|a dozen|half(?: a)? dozen)`;
const toNumber = (text: string): number | null => {
  const word = text.toLowerCase().trim();
  if (word === 'a dozen') return 12;
  if (/^half(?: a)? dozen$/.test(word)) return 6;
  if (word in NUMBER_WORDS) return NUMBER_WORDS[word];
  const value = Number(word.replace(/,/g, ''));
  return Number.isSafeInteger(value) ? value : null;
};

const VOLUME_FACTORS: Record<string, number> = { ml: 1, cl: 10, l: 1000, lt: 1000, ltr: 1000, ltrs: 1000, litre: 1000, litres: 1000, liter: 1000, liters: 1000 };
const SIZE = /(\d+(?:\.\d+)?)\s*(ml|cl|ltrs?|lt|litres?|liters?|l)\b/i;

// Emoji, pictographs and their joiners/selectors; bullets and list numbering.
// (constructor form: the platform tsconfig targets ES5, which rejects a /u literal)
const EMOJI = new RegExp(String.raw`[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{FE0F}\u{200D}\u{20E3}]`, 'gu');
const BULLET = /^\s*(?:[-–—*•·▪▫◦●○►▶➤➜→>✓✔☐☑]+|\(?\d{1,2}[.)]\s|\d{1,2}[.)](?=[a-z])|#\d+\s)\s*/i;

const clean = (value: string) => value.replace(/\s+/g, ' ').trim();
const trimSeparators = (value: string) => value.replace(/^[\s\-–—:=,;.|+&*]+|[\s\-–—:=,;.|+&*@]+$/g, '').replace(/^(?:of|for)\s+/i, '').replace(/\s+(?:of|for)$/i, '').trim();

/** Splits pasted text into candidate lines: newlines, plus commas/semicolons
 * that are not inside a number ("1,000"). */
function splitLines(text: string): string[] {
  return text.replace(/\r\n?/g, '\n').split('\n')
    .flatMap(line => line.split(/;|,(?!\d{3}\b)/))
    .map(line => line.trim()).filter(Boolean);
}

/** One pasted line → name/quantity/unit/size, or null for headers, greetings
 * and lines with no drink in them ("Drinks for Saturday:", "Thanks 🙏"). */
export function parseListLine(raw: string): ParsedListLine | null {
  let text = clean(raw.replace(EMOJI, ' ').replace(/[✖✕]/g, ' x '));
  text = text.replace(BULLET, '');
  if (!/[a-z]/i.test(text)) return null;
  // Headers end with a colon and carry no number ("Drinks list:").
  if (/:\s*$/.test(text) && !/\d/.test(text)) return null;
  if (/^(?:hi|hello|thanks?|thank you|pls|please|regards|total|drinks?(?: list)?|list|note)\b[\s!.]*$/i.test(text)) return null;
  if (/^(?:hi|hello|hey|good (?:morning|afternoon|evening)|dear)\b/i.test(text) && !/\d/.test(text)) return null;
  // Titles: "Drinks for Tunde's 40th", "List for the wedding", "Order for Saturday".
  if (/^(?:(?:the\s+)?(?:drinks?|list|order|shopping list)(?:\s+list)?\s+for|for\s+the)\b/i.test(text)) return null;

  let quantity: number | null = null;
  let unit: ListUnit | null = null;
  let packSize: number | undefined;
  let sizeMl: number | undefined;
  let sizeLabel: string | undefined;
  const take = (pattern: RegExp, onMatch: (match: RegExpMatchArray) => boolean | void) => {
    const match = text.match(pattern);
    if (!match || match.index === undefined) return false;
    if (onMatch(match) === false) return false;
    text = clean(`${text.slice(0, match.index)} ${text.slice(match.index + match[0].length)}`);
    return true;
  };

  // Age statements are part of the name ("Glenfiddich 12 years", "Macallan 18yo").
  const ages: string[] = [];
  text = text.replace(/\b(\d{1,2})\s*(?:-?\s*(?:years?|yrs?|yo|y\.o\.?)(?:\s+old)?)\b/gi, (_, age) => { ages.push(`${age} Years`); return ` __AGE${ages.length - 1}__ `; });

  // Pack spec "24x33cl" / "12 x 75cl": bottles per carton + bottle size.
  take(/(\d{1,3})\s*[x×*]\s*(\d+(?:\.\d+)?)\s*(ml|cl|ltrs?|lt|litres?|liters?|l)\b/i, match => {
    packSize = Number(match[1]);
    sizeMl = Number(match[2]) * VOLUME_FACTORS[match[3].toLowerCase()];
    sizeLabel = `${match[2]}${match[3].toLowerCase()}`;
  });
  if (sizeMl === undefined) take(SIZE, match => {
    sizeMl = Number(match[1]) * VOLUME_FACTORS[match[2].toLowerCase()];
    sizeLabel = `${match[1]}${match[2].toLowerCase()}`;
  });
  // "pack of 12" / "carton of 24" states the pack, not the order quantity.
  take(new RegExp(`\\b(carton|ctn|case|crate|pack)s?\\s+of\\s+(\\d{1,3})\\b`, 'i'), match => {
    // only when another number gives the quantity ("2 cartons of 24 Heineken")
    const rest = text.replace(match[0], '');
    if (!/\d/.test(rest) && !/\b(?:one|two|three|four|five|six|seven|eight|nine|ten|dozen)\b/i.test(rest)) return false;
    packSize = Number(match[2]);
    unit = unitOf(match[1]);
  });

  const accept = (value: string | undefined, unitWord?: string) => {
    const count = value === undefined ? null : toNumber(value);
    if (count === null || count < 1 || count > MAX_QUANTITY) return false;
    quantity = count;
    if (unitWord && !unit) unit = unitOf(unitWord);
    return true;
  };
  const found =
    // "2 cartons", "12 bottles", "a dozen bottles", "10 packs" ("2 carton on X": "on" is a typo for "of")
    take(new RegExp(`(?:^|\\s)${NUM}\\s*(${UNIT_ALT})\\b(?:\\s+o[fn]\\b)?`, 'i'), match => accept(match[1], match[2]))
    // "x 6", "x6", "×6", "* 6", "- 6"
    || take(new RegExp(`(?:^|\\s|\\b)(?:[x×*]|qty:?|quantity:?)\\s*${NUM}(?:\\s*${UNIT_ALT})?\\b`, 'i'), match => {
      const unitWord = match[0].match(new RegExp(UNIT_ALT, 'i'))?.[0];
      return accept(match[1], unitWord && unitWord.toLowerCase() !== 'x' ? unitWord : undefined);
    })
    // "6x Hennessy", "6 x Hennessy"
    || take(new RegExp(`^${NUM}\\s*[x×*]\\s+`, 'i'), match => accept(match[1]))
    || take(new RegExp(`^${NUM}\\s*[x×*](?=[a-z])`, 'i'), match => accept(match[1]))
    // trailing "Coke 50", "Moet - 12", "Water: 20"
    || take(new RegExp(`(?:\\s|[-–—:=])\\s*${NUM}\\s*$`, 'i'), match => accept(match[1]))
    // leading "12 Moet"
    || take(new RegExp(`^${NUM}\\s+(?=\\S)`, 'i'), match => accept(match[1]));
  if (!found) {
    // A bare unit word still tells us the unit ("Heineken carton").
    take(new RegExp(`\\b${UNIT_ALT}\\b`, 'i'), match => { unit = unitOf(match[0]); });
  } else {
    // A unit word left elsewhere on the line ("Heineken 2 x cartons").
    if (!unit) take(new RegExp(`\\b${UNIT_ALT}\\b`, 'i'), match => { unit = unitOf(match[0]); });
  }

  let name = trimSeparators(text.replace(/__AGE(\d+)__/g, (_, index) => ages[Number(index)]).replace(/\(\s*\)/g, ''));
  name = clean(name.replace(/^\(|\)$/g, ''));
  if (!/[a-z]/i.test(name)) return null;
  return {
    raw: clean(raw), name: name.slice(0, 120), quantity, unit,
    ...(sizeMl !== undefined && Number.isFinite(sizeMl) && sizeMl > 0 ? { sizeMl, sizeLabel } : {}),
    ...(packSize && packSize >= 2 ? { packSize } : {}),
  };
}

/** Pasted text → up to {@link MAX_LIST_LINES} lines. `extra` counts the
 * drink lines beyond the cap, so the review can say they were left out. */
export function parseList(text: string): { lines: ParsedListLine[]; extra: number } {
  const lines = splitLines(String(text ?? '').slice(0, 8000)).map(parseListLine).filter((line): line is ParsedListLine => line !== null);
  return { lines: lines.slice(0, MAX_LIST_LINES), extra: Math.max(0, lines.length - MAX_LIST_LINES) };
}

// ── Matching ────────────────────────────────────────────────────────────────

/** A catalogue product reduced to what the review needs. `sizes` are single
 * containers (no packs); `packs` are the same product's case listings. */
export type ListCandidate = {
  productId: string;
  slug: string;
  name: string;
  image?: string;
  /** Planner category (`plannerKeyForCategory`), for the sidebar's "left" counts. */
  category?: string;
  /** `packSize`/`packPrice`: the shop's pack offer for this size — N bottles
   * make a pack and each then costs `packPrice` (product page "Buy N+"). */
  sizes: Array<{ label: string; volumeMl?: number; price: number; packSize?: number; packPrice?: number }>;
  packs: Array<{ packSize: number; bottleMl?: number }>;
};

/** Per size label (lower-case) → the shop's pack offer, from the product page payload. */
export type PackInfo = Record<string, { packSize: number; packPrice?: number }>;

type PackSize = { size?: string; displayName?: string; pricing?: { packThreshold?: number | null; packUnitPrice?: number | null } };
/** The product page payload → pack offers per size label. Only
 * `/api/products/slug/:slug` publishes them; search cards leave them out. */
export function packInfoFromProduct(product: { availableAt?: Array<{ sizes?: PackSize[] }>; sizes?: PackSize[] } | null | undefined): PackInfo {
  const info: PackInfo = {};
  const sizes = [...(product?.availableAt ?? []).flatMap(entry => entry.sizes ?? []), ...(product?.sizes ?? [])];
  for (const size of sizes) {
    const label = String(size.displayName || size.size || '').replace(/\s+/g, ' ').trim().toLowerCase();
    const packSize = Number(size.pricing?.packThreshold);
    if (!label || !Number.isInteger(packSize) || packSize < 2) continue;
    const packPrice = Number(size.pricing?.packUnitPrice) || undefined;
    const existing = info[label];
    if (!existing || (packPrice && (!existing.packPrice || packPrice < existing.packPrice))) info[label] = { packSize, ...(packPrice ? { packPrice } : {}) };
  }
  return info;
}

/** The candidate with each size's pack offer filled in. */
export function withPackInfo(candidate: ListCandidate, info: PackInfo | undefined): ListCandidate {
  if (!info) return candidate;
  return { ...candidate, sizes: candidate.sizes.map(size => {
    const pack = info[size.label.toLowerCase()];
    return pack && pack.packSize >= 2 ? { ...size, packSize: pack.packSize, ...(pack.packPrice && pack.packPrice < size.price ? { packPrice: pack.packPrice } : {}) } : size;
  }) };
}

/** Price per bottle for `units` of this size: the pack price once the order
 * reaches the pack size, like the cart does. */
export function unitPriceFor(size: ListCandidate['sizes'][number], units: number): number {
  return size.packPrice && size.packSize && units >= size.packSize ? size.packPrice : size.price;
}

// Everyday shorthand → the catalogue's own words (search AND scoring).
const ALIASES: Array<[RegExp, string]> = [
  [/\b(?:coke|coca[\s-]?cola|cocacola)\b/gi, 'coca-cola'],
  [/\b(?:jd)\b/gi, "jack daniel's"],
  [/\b(?:jw)\b/gi, 'johnnie walker'],
  [/\b(?:moet|moët)\b/gi, 'moet'],
  [/^(?:water|bottled water|pure water)$/gi, 'table water'],
  [/\bv\.s\.o\.p\.?\b/gi, 'vsop'],
  [/\bv\.s\.?\b/gi, 'vs'],
  [/\bx\.o\.?\b/gi, 'xo'],
];
export const aliasName = (name: string) => ALIASES.reduce((text, [pattern, value]) => text.replace(pattern, value), clean(name));

const STOP = new Set(['of', 'the', 'and', 'a', 'an', 'with', 'x', 'for', 'drink', 'drinks', 'bottle', 'bottles']);
/** Lowercased, accent-free tokens; "V.S." → "vs", "Coca-Cola" → "coca cola". */
export function nameTokens(name: string): string[] {
  return String(name ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/(\b[a-z])\.(?=[a-z]\.?)/g, '$1').replace(/\.(?=\s|$|\))/g, '')
    .replace(/'s\b/g, 's').replace(/[^a-z0-9]+/g, ' ').trim().split(' ')
    .filter(token => token && !STOP.has(token));
}

function editDistanceAtMost1(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++edits > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else if (a[i + 1] === b[j] && a[i] === b[j + 1]) { i += 2; j += 2; } // swapped letters
    else { i++; j++; }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}
/** Token match that forgives one typo ("hennesy") and short prefixes ("henn"). */
function tokenMatches(want: string, have: string): boolean {
  if (want === have) return true;
  if (/^\d+$/.test(want) || /^\d+$/.test(have)) return false;
  if (want.length >= 4 && have.startsWith(want)) return true;
  return want.length >= 5 && have.length >= 5 && editDistanceAtMost1(want, have);
}

/** 0–1: the share of the line's words found in the product name. */
export function matchScore(lineName: string, productName: string): number {
  const want = nameTokens(aliasName(lineName));
  const have = nameTokens(productName);
  if (!want.length || !have.length) return 0;
  // An age statement is the bottle: "Glenfiddich 16" is never Glenfiddich 18.
  const haveNumbers = have.filter(token => /^\d+$/.test(token));
  if (haveNumbers.length && want.some(token => /^\d+$/.test(token) && !haveNumbers.includes(token))) return 0;
  return want.filter(token => have.some(other => tokenMatches(token, other))).length / want.length;
}

/** Below this the line is "Not found" rather than a wrong bottle. */
export const MATCH_THRESHOLD = 0.6;
const PLAIN = new Set(['original', 'classic', 'standard', 'brut', 'premium']);

/** Words that mark a special release rather than the everyday bottle. */
const EDITION = new Set(['limited', 'edition', 'collector', 'collectors', 'anniversary', 'commemorative', 'version', 'release']);

/** Candidates ordered best first, weak matches dropped. Ties go to the
 * standard bottle over a limited / collector / anniversary edition (unless
 * the line asks for one), then to the name with fewest extra words (the plain
 * "Hennessy VS" over "Hennessy VS Gold"), then to the search order. */
export function rankCandidates(lineName: string, candidates: ListCandidate[]): ListCandidate[] {
  const want = nameTokens(aliasName(lineName));
  const seen = new Set<string>();
  return candidates
    .map((candidate, index) => {
      const have = nameTokens(candidate.name);
      const unasked = have.filter(token => !want.some(other => tokenMatches(other, token)));
      const extra = unasked.filter(token => !PLAIN.has(token)).length;
      const edition = unasked.some(token => EDITION.has(token)) ? 1 : 0;
      return { candidate, index, score: matchScore(lineName, candidate.name), edition, extra };
    })
    .filter(entry => entry.score >= MATCH_THRESHOLD && entry.candidate.sizes.length > 0)
    .sort((a, b) => b.score - a.score || a.edition - b.edition || a.extra - b.extra || a.index - b.index)
    .filter(entry => !seen.has(entry.candidate.productId) && Boolean(seen.add(entry.candidate.productId)))
    .map(entry => entry.candidate);
}

/** For a line with no match: the nearest things the shop does have, so the
 * customer can pick one instead of searching. Same brand first (the line's
 * first word, e.g. "martell vsop" → the Martells); with no brand hit, any
 * bottle sharing a word ("Courvoisier VSOP" → other VSOPs). Search order is
 * kept within each group; editions go last. */
export function closestCandidates(lineName: string, candidates: ListCandidate[], limit = 4): ListCandidate[] {
  const want = nameTokens(aliasName(lineName)).filter(token => !/^\d+$/.test(token));
  if (!want.length) return [];
  const seen = new Set<string>();
  const buyable = candidates.filter(candidate => candidate.sizes.length > 0
    && !seen.has(candidate.productId) && Boolean(seen.add(candidate.productId)));
  const withTokens = buyable.map((candidate, index) => ({ candidate, index, have: nameTokens(candidate.name) }));
  const brand = withTokens.filter(entry => entry.have.some(token => tokenMatches(want[0], token)));
  const pool = brand.length ? brand : withTokens.filter(entry => entry.have.some(token => want.some(other => tokenMatches(other, token))));
  const edition = (have: string[]) => have.some(token => EDITION.has(token) && !want.some(other => tokenMatches(other, token))) ? 1 : 0;
  return pool
    .sort((a, b) => edition(a.have) - edition(b.have) || a.index - b.index)
    .slice(0, Math.max(0, limit))
    .map(entry => entry.candidate);
}

/** Search terms to try in order until one gives a match: the line as written
 * (with shorthand expanded), its longest word, then that word's first four
 * letters (catches typos like "Hennesy"). */
export function searchQueries(lineName: string): string[] {
  const full = aliasName(lineName).toLowerCase().slice(0, 80);
  const words = nameTokens(full).filter(token => !/^\d+$/.test(token));
  const longest = [...words].sort((a, b) => b.length - a.length)[0];
  const queries = [full];
  if (longest && longest !== full) queries.push(longest);
  if (longest && longest.length >= 6) queries.push(longest.slice(0, 4));
  return [...new Set(queries.filter(Boolean))];
}

/** Which of a product's sizes the line means: the stated size (±5ml); a can
 * for "cans"; the nearest size to a stated one the shop lacks; otherwise the
 * standard 75cl → 70cl → 1L bottle; else the first. */
export function chooseSize(candidate: ListCandidate, line: Pick<ParsedListLine, 'sizeMl' | 'unit'>): number {
  const sizes = candidate.sizes;
  if (!sizes.length) return -1;
  if (line.sizeMl) {
    const exact = sizes.findIndex(size => size.volumeMl !== undefined && Math.abs(size.volumeMl - line.sizeMl!) <= 5);
    if (exact >= 0) return exact;
  }
  if (line.unit === 'can') {
    const can = sizes.findIndex(size => /\bcan\b/i.test(size.label));
    if (can >= 0) return can;
  }
  if (line.sizeMl) {
    // The shop lacks the stated size: the nearest one it has (50cl → 60cl).
    let nearest = -1;
    sizes.forEach((size, index) => {
      if (size.volumeMl === undefined) return;
      if (nearest < 0 || Math.abs(size.volumeMl - line.sizeMl!) < Math.abs(sizes[nearest].volumeMl! - line.sizeMl!)) nearest = index;
    });
    if (nearest >= 0) return nearest;
  }
  for (const target of [750, 700, 1000]) {
    const hit = sizes.findIndex(size => size.volumeMl === target);
    if (hit >= 0) return hit;
  }
  return 0;
}

const PACK_UNITS: ListUnit[] = ['carton', 'case', 'crate', 'pack'];
/** Bottles per carton for this line: the line's own "24x33cl", else the
 * size's pack offer (Martell VS: 6), else the product's case listing. */
export function packSizeFor(line: ParsedListLine, candidate: ListCandidate | null, sizeIndex: number): number | undefined {
  if (line.packSize) return line.packSize;
  const size = candidate?.sizes[sizeIndex];
  if (!candidate || !size) return undefined;
  if (size.packSize) return size.packSize;
  return candidate.packs.find(pack => !pack.bottleMl || !size.volumeMl || Math.abs(pack.bottleMl - size.volumeMl) <= 5)?.packSize;
}

export type ListRowItem = Omit<BottleListItem, 'id'>;
/** The planner row for one reviewed line — names, sizes and quantities only,
 * never prices. Cartons/cases become bottles when the pack size is known;
 * otherwise the unit stays as written (cases) with the word kept in the size. */
export function listLineToItem(line: ParsedListLine, candidate: ListCandidate | null, sizeIndex = candidate ? chooseSize(candidate, line) : -1, quantity = line.quantity ?? 1): ListRowItem {
  const count = Math.min(MAX_QUANTITY, Math.max(1, Math.round(quantity)));
  const size = candidate?.sizes[sizeIndex];
  const pack = line.unit && PACK_UNITS.includes(line.unit) ? packSizeFor(line, candidate, sizeIndex) : undefined;
  let unit: BottleUnit = line.unit === 'can' ? 'cans' : 'bottles';
  let units = count;
  let sizeText = size?.label ?? line.sizeLabel ?? '';
  if (line.unit && PACK_UNITS.includes(line.unit)) {
    if (pack && count * pack <= MAX_QUANTITY) {
      units = count * pack;
      if (size && /\bcan\b/i.test(size.label)) unit = 'cans';
    } else {
      unit = 'cases';
      sizeText = [sizeText, `${line.unit}s, pack size to confirm`].filter(Boolean).join(' · ');
    }
  }
  const base = { size: sizeText.slice(0, 60), unit, quantity: String(units) };
  if (!candidate) return { name: line.name.slice(0, 120), ...base };
  return {
    name: candidate.name.slice(0, 120), productId: candidate.productId, slug: candidate.slug,
    ...(candidate.image ? { image: candidate.image } : {}), ...base,
  };
}

/** Adds reviewed rows to the planner list (or replaces it). The same product
 * at the same size and unit merges into one row; the list keeps
 * {@link MAX_LIST_LINES} entries and reports how many did not fit. */
export function mergeListItems(existing: BottleListItem[], rows: ListRowItem[], replace = false): { items: BottleListItem[]; dropped: number } {
  const items = replace ? [] : existing.map(item => ({ ...item }));
  let dropped = 0;
  for (const row of rows) {
    const same = items.find(item => item.unit === row.unit && item.size === row.size &&
      (row.productId ? item.productId === row.productId : !item.productId && item.name.trim().toLowerCase() === row.name.trim().toLowerCase()));
    if (same) {
      same.quantity = String(Math.min(MAX_QUANTITY, (Number(same.quantity) || 0) + Number(row.quantity)));
      continue;
    }
    if (items.length >= MAX_LIST_LINES) { dropped++; continue; }
    let next = 1; while (items.some(item => item.id === `bottle-${next}`)) next++;
    items.push({ ...row, id: `bottle-${next}` });
  }
  return { items, dropped };
}
