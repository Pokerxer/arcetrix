// Filter-taxonomy data layer for the shop sidebar (audit item 8, 2026-12-05).
//
// Everything the sidebar displays about categories, subcategories and brands is
// normalized HERE, once — never re-derived in JSX string code:
//
//   - labels: DB `name` wins (real accents, real capitalization); lowercase
//     first letters are fixed up; raw slugs get title-cased; trailing numeric
//     suffixes ("Blended Malt Scotch 1") are stripped for display;
//   - dedupe: case/whitespace/numeric-suffix variants of the same label
//     collapse into ONE filter value (canonical = shortest member). `aliases`
//     expands a selection to every member slug when the URL is written (the
//     server matches category slugs exactly) and `fold` maps URL members back
//     to the canonical value when the URL is read;
//   - beverage-only: the platform marketplace is a drinks catalogue — retail
//     leftovers (beauty, home, snacks, vape, …) never reach the sidebar;
//   - hierarchy: a small set of parent groups (Spirits, Wine, …); categories
//     belong to their group and subcategories to their parent category, so the
//     sidebar can progressively disclose instead of listing everything flat.
//
// Count maps stay keyed by raw facet values; use `foldCounts` to sum variant
// counts into the canonical value the sidebar renders.

export interface FacetOption {
  /** Canonical facet value — what the checkbox toggles and what URL reads fold to. */
  value: string;
  /** Human label for display. */
  label: string;
}

export interface SubCategoryFamily {
  /** Parent category slug — the category row these subcategories hang off. */
  parentSlug: string;
  parentLabel: string;
  options: FacetOption[];
}

export interface CategoryGroup {
  key: string;
  label: string;
  categories: FacetOption[];
  subFamilies: SubCategoryFamily[];
  /** Every member facet value in the group (canonicals + collapsed variants). */
  memberValues: string[];
}

export interface LetterGroup {
  letter: string;
  options: FacetOption[];
}

export interface FacetTaxonomy {
  groups: CategoryGroup[];
  /** Subcategory slug → parent category slug (for lookup when only a sub is known). */
  subParents: Record<string, string>;
  /** Subcategory canonical value → parent category human label. */
  subParentLabels: Record<string, string>;
  brandGroups: LetterGroup[];
  /** Human label per canonical facet value (categories, subs, brands). */
  labels: Record<string, string>;
  /** Canonical value → every member facet value (itself + collapsed variants). */
  aliases: Record<string, string[]>;
  /** Facet member value → canonical value (the inverse of `aliases`). */
  fold: Record<string, string>;
}

export interface RawCategoryFacet {
  slug: string;
  name?: string | null;
  type?: string | null;
}

export interface RawSubCategoryFacet {
  slug: string;
  name?: string | null;
  parent?: { slug?: string | null; name?: string | null } | null;
}

export interface RawBrandFacet {
  name: string;
  slug?: string | null;
}

// ── Beverage-only rule (AGENTS.md: the marketplace is beverage-only) ─────────
// Category types that are NOT drinks or drink-adjacent bar goods. Vapes are
// age-restricted deliverables that sell through tenant store surfaces only
// (DRI-5) — never advertise them in the platform filter rail.
const NON_BEVERAGE_TYPES = new Set([
  'snack', 'nuts', 'beauty', 'home', 'vape',
  'electronics', 'fashion', 'general_retail',
]);
const NON_BEVERAGE_SLUG_PATTERN =
  /beauty|grooming|fashion|electronic|home-living|^nuts|snack|vape|e-cigarette|cigar|shisha|hookah/i;

export function isNonBeverageCategory(category: { slug: string; type?: string | null }): boolean {
  const type = (category.type ?? '').toLowerCase();
  if (type && NON_BEVERAGE_TYPES.has(type)) return true;
  return NON_BEVERAGE_SLUG_PATTERN.test(category.slug);
}

// ── Parent groups (ordered — first pattern hit wins) ─────────────────────────
// Order matters: "sparkling-wine" must group under Champagne & Sparkling, and
// cocktail *accessories* must reach Bar Extras before the RTD "cocktail"
// pattern can mis-group them. Patterns test `type + slug` together so slugs
// without a DB type still classify.
const GROUP_DEFS: Array<{ key: string; label: string; pattern: RegExp }> = [
  { key: 'champagne-sparkling', label: 'Champagne & Sparkling', pattern: /champagne|sparkling|prosecco|cava|asti|spumante/i },
  { key: 'beer-cider', label: 'Beer & Cider', pattern: /\bbeer|cider|lager|ale\b|stout|ipa\b|perry/i },
  { key: 'wine', label: 'Wine', pattern: /wine|sake/i },
  { key: 'spirits', label: 'Spirits', pattern: /whisk|scotch|bourbon|rye\b|vodka|gin\b|rum\b|tequila|brandy|cognac|soju|baijiu|shochu|mezcal|spirit|sake/i },
  { key: 'bar-extras', label: 'Bar Extras & Gifts', pattern: /glassware|bar_tools|bar-tools|accessor|gift|decanters|drinkware|flask|carafe|opener|cooler/i },
  { key: 'liqueurs-rtds', label: 'Liqueurs & RTDs', pattern: /liqueur|aperitif|digestif|bitters|ready-to-drink|cocktail/i },
  { key: 'soft-drinks-mixers', label: 'Soft Drinks & Mixers', pattern: /coffee|tea\b|juice|soda|water|milk|yogurt|dairy|functional|syrup|soft[-_ ]?drink|mixer|non[-_ ]?alcoholic|fermented|energy/i },
];

const OTHER_GROUP = 'other';

function groupKeyFor(type: string | null | undefined, slug: string): string {
  const haystack = `${type ?? ''} ${slug}`;
  for (const def of GROUP_DEFS) {
    if (def.pattern.test(haystack)) return def.key;
  }
  return OTHER_GROUP;
}

// Named families render in their declared order; 'other' last.
function groupOrder(key: string): number {
  const index = GROUP_DEFS.findIndex((def) => def.key === key);
  return index === -1 ? GROUP_DEFS.length : index;
}

// ── Label hygiene ────────────────────────────────────────────────────────────

/** "blended-malt-scotch-1" → "Blended Malt Scotch 1" (slug → words). */
export function humanizeFacetLabel(value: string): string {
  const words = value.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  return words.replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Display label for one raw facet value. A DB `name` is preferred (it already
 * has accents and real capitalization — only a lowercase first letter is
 * fixed up); a raw slug is title-cased. A trailing numeric data-entry suffix
 * is stripped either way ("Blended Malt Scotch 1" → "Blended Malt Scotch"),
 * while digits inside the name ("Aged 21 Year Scotch") are untouched.
 */
export function facetLabel(value: string, dbName?: string | null): string {
  let label = (dbName ?? '').trim() || humanizeFacetLabel(value);
  label = label.replace(/\s+\d+$/, '');
  if (/^[a-z]/.test(label)) {
    label = label[0].toUpperCase() + label.slice(1);
  }
  return label;
}

/** Dedupe key: case/whitespace-insensitive, numeric suffix gone. */
function dedupeKey(label: string): string {
  return label.toLowerCase().replace(/\s+/g, ' ').replace(/\s+\d+$/, '').trim();
}

interface FacetFamily {
  canonical: string;
  label: string;
  members: string[];
}

interface RawValue {
  value: string;
  label?: string | null;
}

/**
 * Collapse near-duplicate facet values (case/whitespace/numeric-suffix
 * variants of one human label) into a single canonical value. The shortest
 * member wins so the server's subcategory prefix rule (request
 * "blended-malt-scotch" also matches "blended-malt-scotch-1") covers the
 * collapsed siblings.
 */
export function dedupeFacetValues(values: RawValue[]): FacetFamily[] {
  const groups = new Map<string, RawValue[]>();
  for (const item of values) {
    const key = dedupeKey(facetLabel(item.value, item.label));
    const bucket = groups.get(key);
    if (bucket) bucket.push(item);
    else groups.set(key, [item]);
  }
  const result: FacetFamily[] = [];
  for (const members of groups.values()) {
    const canonical = members
      .map((m) => m.value)
      .sort((a, b) => a.length - b.length || a.localeCompare(b))[0];
    // The most human of the member labels becomes the display text.
    const label = facetLabel(canonical, members.find((m) => m.label)?.label);
    result.push({ canonical, label, members: members.map((m) => m.value) });
  }
  return result.sort((a, b) => a.label.localeCompare(b.label));
}

// ── Facet taxonomy builder ───────────────────────────────────────────────────

export function buildFacetTaxonomy(
  rawCategories: RawCategoryFacet[],
  rawSubCategories: RawSubCategoryFacet[],
  rawBrands: RawBrandFacet[],
): FacetTaxonomy {
  const labels: Record<string, string> = {};
  const aliases: Record<string, string[]> = {};
  const fold: Record<string, string> = {};

  const register = (family: FacetFamily) => {
    labels[family.canonical] = family.label;
    if (family.members.length > 1) {
      aliases[family.canonical] = family.members;
      for (const member of family.members) {
        if (member !== family.canonical) fold[member] = family.canonical;
      }
    }
  };

  // ── Categories: beverage-only, grouped by family ──────────────────────────
  const kept = rawCategories.filter(
    (c) => c.slug && !isNonBeverageCategory({ slug: c.slug, type: c.type }),
  );
  const categoryFamilies = dedupeFacetValues(
    kept.map((c) => ({ value: c.slug, label: c.name })),
  );
  categoryFamilies.forEach(register);

  const groupsByKey = new Map<string, CategoryGroup>();
  const groupFor = (key: string): CategoryGroup => {
    let group = groupsByKey.get(key);
    if (!group) {
      const def = GROUP_DEFS.find((d) => d.key === key);
      group = { key, label: def?.label ?? 'Other', categories: [], subFamilies: [], memberValues: [] };
      groupsByKey.set(key, group);
    }
    return group;
  };

  const typeBySlug = new Map(kept.map((c) => [c.slug, c.type ?? null]));
  const categoryGroupKey = new Map<string, string>();
  for (const family of categoryFamilies) {
    const key = groupKeyFor(typeBySlug.get(family.canonical), family.canonical);
    categoryGroupKey.set(family.canonical, key);
    const group = groupFor(key);
    group.categories.push({ value: family.canonical, label: family.label });
    group.memberValues.push(...family.members);
  }

  // ── Subcategories: grouped under their parent category ────────────────────
  const rawSubsByParent = new Map<string, RawValue[]>();
  const subParents: Record<string, string> = {};
  const beverageCategorySlugs = new Set(categoryFamilies.map((f) => f.canonical));

  for (const raw of rawSubCategories) {
    if (!raw.slug) continue;
    // Parent from the DB link; fall back to the server's own matching rules
    // (subCategory slug prefixed/suffixed by the category slug).
    let parentSlug = raw.parent?.slug ?? null;
    if (!parentSlug) {
      parentSlug =
        [...beverageCategorySlugs]
          .filter((cat) => raw.slug.startsWith(`${cat}-`) || raw.slug.endsWith(`-${cat}`))
          .sort((a, b) => b.length - a.length)[0] ?? null;
    }
    if (!parentSlug || !beverageCategorySlugs.has(parentSlug)) continue; // orphan / non-beverage tree
    const bucket = rawSubsByParent.get(parentSlug) ?? [];
    bucket.push({ value: raw.slug, label: raw.name });
    rawSubsByParent.set(parentSlug, bucket);
    subParents[raw.slug] = parentSlug;
  }

  const subParentLabels: Record<string, string> = {};
  for (const [parentSlug, raws] of rawSubsByParent) {
    const families = dedupeFacetValues(raws);
    families.forEach(register);
    for (const family of families) {
      for (const member of family.members) subParents[member] = parentSlug;
    }
    const parentGroupKey = categoryGroupKey.get(parentSlug) ?? OTHER_GROUP;
    const parentLabel = labels[parentSlug] ?? humanizeFacetLabel(parentSlug);
    for (const family of families) subParentLabels[family.canonical] = parentLabel;
    groupFor(parentGroupKey).subFamilies.push({
      parentSlug,
      parentLabel,
      options: families.map((f) => ({ value: f.canonical, label: f.label })),
    });
  }
  for (const group of groupsByKey.values()) {
    group.subFamilies.sort((a, b) => a.parentLabel.localeCompare(b.parentLabel));
  }

  // ── Brands: A–Z letter groups ─────────────────────────────────────────────
  const brandFamilies = dedupeFacetValues(
    rawBrands.filter((b) => b.name?.trim()).map((b) => ({ value: b.name, label: b.name })),
  );
  brandFamilies.forEach(register);
  const brandGroups = groupLetters(
    brandFamilies.map((f) => ({ value: f.canonical, label: f.label })),
  );

  const groups = [...groupsByKey.values()].sort(
    (a, b) => groupOrder(a.key) - groupOrder(b.key) || a.label.localeCompare(b.label),
  );

  return { groups, subParents, subParentLabels, brandGroups, labels, aliases, fold };
}

export function groupLetters(options: FacetOption[]): LetterGroup[] {
  const byLetter = new Map<string, FacetOption[]>();
  for (const option of options) {
    const letter = /^[a-z]/i.test(option.label) ? option.label[0].toUpperCase() : '#';
    const bucket = byLetter.get(letter) ?? [];
    bucket.push(option);
    byLetter.set(letter, bucket);
  }
  return [...byLetter.entries()]
    .sort(([a], [b]) => (a === '#' ? 1 : b === '#' ? -1 : a.localeCompare(b)))
    .map(([letter, opts]) => ({ letter, options: opts }));
}

/**
 * Fold raw facet values (URL members, product facet keys) onto their canonical
 * value, preserving order and dropping duplicates.
 */
export function foldFacetValues(values: string[], fold: Record<string, string>): string[] {
  const out: string[] = [];
  for (const value of values) {
    const canonical = fold[value] ?? value;
    if (!out.includes(canonical)) out.push(canonical);
  }
  return out;
}

/**
 * Sum variant counts into the canonical value: counts keyed by raw facet
 * values become counts keyed by the value the sidebar renders.
 */
export function foldCounts(
  counts: Record<string, number>,
  fold: Record<string, string>,
): Record<string, number> {
  const folded: Record<string, number> = {};
  for (const [value, count] of Object.entries(counts)) {
    const key = fold[value] ?? value;
    folded[key] = (folded[key] ?? 0) + count;
  }
  return folded;
}
