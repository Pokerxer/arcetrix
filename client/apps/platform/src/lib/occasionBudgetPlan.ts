import type { CategoryQuantity } from './occasionQuantityPlan';

/** Stated budget bands (lib/wizardState BUDGET_RANGES) → the band's upper
 * bound as a working cap. Exact amounts win; "Over ₦10M" has no cap. */
const BUDGET_BAND_CAPS: Record<string, number> = {
  'Under ₦250,000': 250000,
  '₦250,000 – ₦500,000': 500000,
  '₦500,000 – ₦1,000,000': 1000000,
  '₦1,000,000 – ₦2,000,000': 2000000,
  '₦2,000,000 – ₦5,000,000': 5000000,
  '₦5,000,000 – ₦10,000,000': 10000000,
};

/** The customer's stated budget as a working cap: an exact amount when typed,
 * else the selected band's upper bound, else undefined (no cap to chase). */
export function budgetCap(budgetAmount?: string, budgetRange = ''): number | undefined {
  if (budgetAmount && /^\d+(?:\.\d{1,2})?$/.test(budgetAmount)) {
    const value = Number(budgetAmount);
    return Number.isSafeInteger(Math.round(value * 100)) ? value : 0;
  }
  return BUDGET_BAND_CAPS[budgetRange];
}

/** drinks.ng-style product allocation: the category's recommended VOLUME
 * (units × the assumed unit size) spread across up to `maxProducts` offers by
 * descending weights (n, n-1, …, 1), each share converted to that offer's own
 * bottles. When every offer matches the assumed size this is exactly the
 * largest-remainder unit split (units sum to the recommendation); when sizes
 * differ (a 330ml-planned beer list priced in 60cl bottles) the bottle count
 * follows the real container so the list never double-buys volume. */
export function productAllocation(line: CategoryQuantity, offers: PlanningOffer[], maxProducts = 6): Array<{ offer: PlanningOffer; units: number }> {
  const usable = offers.filter(offer => Number.isFinite(offer.price) && offer.price > 0 &&
    Number.isFinite(offer.volumeMl) && offer.volumeMl > 0 && Number.isFinite(offer.stock) && offer.stock > 0).slice(0, maxProducts);
  if (!usable.length || line.units <= 0) return [];
  return spreadVolume(line.units * line.unitMl, usable);
}

/** Split a target volume (ml) across offers by descending weights, in each
 * offer's own bottles: floor every share, then hand out whole bottles in
 * order until the volume is covered. */
export function spreadVolume(volumeMl: number, offers: PlanningOffer[]): Array<{ offer: PlanningOffer; units: number }> {
  const count = offers.length;
  if (!count || !(volumeMl > 0)) return [];
  const weights = offers.map((_, index) => count - index);
  const weightSum = weights.reduce((sum, weight) => sum + weight, 0);
  const units = offers.map((offer, index) => Math.floor(Number((volumeMl * weights[index] / weightSum / offer.volumeMl).toFixed(10))));
  const covered = () => units.reduce((sum, quantity, index) => sum + quantity * offers[index].volumeMl, 0);
  for (let index = 0; covered() < volumeMl - 1e-6; index = (index + 1) % count) units[index] += 1;
  return units.map((quantity, index) => ({ offer: offers[index], units: quantity }));
}

/** The catalogue price of an allocation: Σ productLineCost (packs first). */
export function allocationCost(allocation: Array<{ offer: PlanningOffer; units: number }>): number {
  return allocation.reduce((sum, { offer, units }) => sum + productLineCost(offer, units), 0);
}

type LinePricing = Pick<PlanningOffer, 'price' | 'packSize' | 'packPrice' | 'packUnitPrice' | 'packThreshold'>;

/** The storefront's pack rate (same rule as the cart's
 * `getEffectiveUnitPrice`): once a line reaches `packThreshold` bottles of
 * this size, EVERY bottle on it is charged `packUnitPrice`. Null when the
 * offer has none, or it is not cheaper. */
export function packRate(offer: Pick<PlanningOffer, 'price' | 'packUnitPrice' | 'packThreshold'>): { unitPrice: number; threshold: number } | null {
  const { packUnitPrice: unitPrice, packThreshold: threshold } = offer;
  if (!unitPrice || unitPrice <= 0 || !threshold || threshold < 2 || unitPrice >= offer.price) return null;
  return { unitPrice, threshold };
}

/** One product line's price — the cheaper of: whole case SKUs at the case
 * price with the remainder as singles, and the pack rate when the line
 * reaches its threshold. A pack priced at or above its singles is ignored
 * (never a worse deal). */
export function productLineCost(offer: LinePricing, units: number): number {
  const packs = packSplit(offer, units);
  const cases = packs ? packs.packs * offer.packPrice! + packs.bottles * offer.price : units * offer.price;
  const rate = packRate(offer);
  return rate && units >= rate.threshold ? Math.min(cases, units * rate.unitPrice) : cases;
}

/** True when the pack rate (not cases or singles) prices this line. */
export function packRateApplied(offer: LinePricing, units: number): boolean {
  const rate = packRate(offer);
  return !!rate && units >= rate.threshold && productLineCost(offer, units) === units * rate.unitPrice && units * rate.unitPrice < units * offer.price;
}

/** A quote is tied to one exact tenant selling size. No catalogue/base price.
 * `packSize`/`packPrice` describe the product's case SKU when one exists:
 * allocation pricing uses PACKS FIRST at the pack price, then fills the
 * remainder with single bottles at the bottle price.
 * `packUnitPrice`/`packThreshold` are the storefront pack rate for this very
 * size (see `packRate`) — loaded from the product page payload. */
/** `subCategory` / `brand`: catalogue ids — "Ways to save" only swaps
 * within the same subcategory or brand (a Demi-Sec is not a Brut). */
export type PlanningOffer = { key: string; id: string; name: string; volumeMl: number; price: number; stock: number; href?: string; image?: string; subCategory?: string; brand?: string; packSize?: number; packPrice?: number; packUnitPrice?: number; packThreshold?: number;
  /** Every single-bottle size of this product (this offer included, smallest
   * first), when there is more than one — the brand row's size switch. The
   * entries carry no `sizes` of their own. */
  sizes?: PlanningOffer[];
  /** The listing's size display name ("Can 440ml", "150cl (Magnum)"). */
  sizeLabel?: string };

/** The pack breakdown for a quantity: packs first, remainder in bottles.
 * Null when the offer has no usable pack, or the pack saves nothing. */
export function packSplit(offer: Pick<PlanningOffer, 'price' | 'packSize' | 'packPrice'>, units: number): { packs: number; packSize?: number; bottles: number } | null {
  if (!offer.packSize || offer.packSize < 2 || !offer.packPrice || offer.packPrice <= 0) return null;
  if (offer.packPrice >= offer.packSize * offer.price) return null;
  const packs = Math.floor(units / offer.packSize);
  return { packs, packSize: offer.packSize, bottles: units - packs * offer.packSize };
}

/** What one pack saves against buying its bottles singly (0 when none). */
export function packSaving(offer: Pick<PlanningOffer, 'price' | 'packSize' | 'packPrice'>): number {
  return packSplit(offer, offer.packSize ?? 0) ? offer.packSize! * offer.price - offer.packPrice! : 0;
}

export function budgetPlan(demand: CategoryQuantity[], offers: PlanningOffer[], budget?: number) {
  // Integer kobo prevents floating point totals exceeding the stated cap.
  const cap = budget === undefined ? Infinity : Number.isFinite(budget) && Number.isSafeInteger(Math.round(budget * 100)) ? Math.max(0, Math.round(budget * 100)) : 0;
  let spent = 0;
  const missing: string[] = [];
  const lines = [...demand].sort((a, b) => Number(b.key === 'water') - Number(a.key === 'water') || Number(a.alcoholic) - Number(b.alcoholic)).map(line => {
    const candidates = offers.filter(x => x.key === line.key && Number.isFinite(x.price) && x.price > 0 &&
      Number.isFinite(x.volumeMl) && x.volumeMl > 0 && Number.isFinite(x.stock) && x.stock > 0 && Number.isSafeInteger(Math.round(x.price * 100)) && Math.round(x.price * 100) > 0);
    // Compare total rounded cost for this demand, not price per bottle.
    const required = (offer: PlanningOffer) => Math.ceil(Number((line.servings * line.servingMl / offer.volumeMl).toFixed(10)));
    const koboFor = (offer: PlanningOffer, units: number) => Math.round(productLineCost(offer, units) * 100);
    // Largest affordable count with pack pricing (cost is monotonic in units).
    const funded = (offer: PlanningOffer) => {
      let high = Math.min(required(offer), Math.floor(offer.stock));
      if (cap === Infinity) return high;
      let low = 0;
      while (low < high) {
        const mid = Math.ceil((low + high) / 2);
        if (koboFor(offer, mid) <= cap - spent) low = mid; else high = mid - 1;
      }
      return low;
    };
    const coverage = (offer: PlanningOffer) => Math.min(line.servings * line.servingMl, funded(offer) * offer.volumeMl);
    candidates.sort((a, b) => coverage(b) - coverage(a) || koboFor(a, funded(a)) - koboFor(b, funded(b)) || a.id.localeCompare(b.id));
    const offer = candidates[0];
    if (!offer) {
      if (line.servings > 0) missing.push(line.key);
      return { ...line, offer: undefined, requiredUnits: 0, fundedUnits: 0, cost: 0, shortfallServings: line.servings };
    }
    const requiredUnits = required(offer);
    const fundedUnits = funded(offer);
    const cost = koboFor(offer, fundedUnits);
    spent += cost;
    return { ...line, offer, requiredUnits, fundedUnits, cost: cost / 100,
      shortfallServings: Math.max(0, line.servings - fundedUnits * offer.volumeMl / line.servingMl) };
  });
  return { lines, missing, cost: spent / 100, complete: lines.every(x => x.shortfallServings === 0) };
}
