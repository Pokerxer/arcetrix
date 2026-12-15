// A4 pricing drawer form state → request bodies, plus the blocking messages
// derived from the SERVER preview. No margin maths here: the client only
// converts inputs to kobo and reads numbers the server computed.
import { formatKobo, koboToNairaInput, nairaInputToKobo } from './format';
import { reasonMeta } from './labels';
import type { AgreementView, PricingModel, PricingPreview, PricingTerms } from './types';

export interface PricingFormState {
  model: PricingModel;
  ratePct: string;
  fixedNaira: string;
  tradeNaira: string;
  /** trade_markup sends EXACTLY ONE of markupMinor (₦) or ratePct (markup %). */
  markupMode: 'naira' | 'pct';
  markupNaira: string;
  markupPct: string;
}

export const EMPTY_PRICING_FORM: PricingFormState = {
  model: 'commission_pct',
  ratePct: '',
  fixedNaira: '',
  tradeNaira: '',
  markupMode: 'naira',
  markupNaira: '',
  markupPct: '',
};

export type TermsResult =
  { ok: true; terms: PricingTerms } | { ok: false; error: string };

function parseRate(input: string): number | null {
  const cleaned = input.replace(/[%\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const rate = Number(cleaned);
  return rate > 0 && rate < 100 ? rate : null;
}

/** Form → preview/PUT body terms. Only the fields of the chosen model are sent. */
export function buildPricingTerms(form: PricingFormState): TermsResult {
  if (form.model === 'commission_pct') {
    const ratePct = parseRate(form.ratePct);
    return ratePct === null
      ? {
          ok: false,
          error: 'Enter a commission between 0 and 100% (up to 2 decimals).',
        }
      : { ok: true, terms: { model: 'commission_pct', ratePct } };
  }
  if (form.model === 'commission_fixed') {
    const fixedMinor = nairaInputToKobo(form.fixedNaira);
    return fixedMinor === null || fixedMinor <= 0
      ? { ok: false, error: 'Enter a fixed commission in ₦ per unit.' }
      : { ok: true, terms: { model: 'commission_fixed', fixedMinor } };
  }
  const tradeMinor = nairaInputToKobo(form.tradeNaira);
  if (tradeMinor === null || tradeMinor <= 0)
    return { ok: false, error: 'Enter the trade price (vendor payout) in ₦.' };
  if (form.markupMode === 'pct') {
    const cleaned = form.markupPct.replace(/[%\s]/g, '');
    const pct = /^\d+(\.\d{1,2})?$/.test(cleaned) ? Number(cleaned) : null;
    // Server: markup % from 0 to below 1000, at most 2 decimals.
    return pct === null || pct >= 1000
      ? { ok: false, error: 'Enter the markup as a percentage from 0 to below 1000 (up to 2 decimals).' }
      : { ok: true, terms: { model: 'trade_markup', tradeMinor, ratePct: pct } };
  }
  const markupMinor = nairaInputToKobo(form.markupNaira);
  if (markupMinor === null)
    return { ok: false, error: 'Enter the markup in ₦ (0 or more).' };
  return {
    ok: true,
    terms: { model: 'trade_markup', tradeMinor, markupMinor },
  };
}

/** Stable key so the debounced preview only refetches when the terms change. */
export function termsKey(terms: PricingTerms): string {
  return JSON.stringify([
    terms.model,
    terms.ratePct ?? null,
    terms.fixedMinor ?? null,
    terms.tradeMinor ?? null,
    terms.markupMinor ?? null,
  ]);
}

/** Inline red reasons that block Save, worded with the server's own numbers. */
export function pricingBlockers(
  preview: PricingPreview | null,
  vendorAgreed: boolean
): string[] {
  const out: string[] = [];
  if (preview) {
    for (const reason of preview.reasons) {
      if (reason === 'shelf_unverified')
        out.push('Verify the shelf price at this branch before saving.');
      else if (reason === 'above_shelf')
        out.push(
          `Pickup total ${formatKobo(preview.pickupPriceMinor)} is above shelf ${formatKobo(preview.shelfPriceMinor)}.`
        );
      else if (reason === 'margin_below_min')
        out.push(
          `Net margin ${formatKobo(preview.netMarginMinor)} is below the ${formatKobo(preview.minMarginMinor)} minimum.`
        );
      else if (reason === 'promotion_mismatch')
        out.push('An in-store promotion does not match the pickup price.');
    }
  }
  if (!vendorAgreed) out.push('Vendor must agree to the payout.');
  return out;
}

/**
 * Save is allowed only with a fresh preview for the current terms, no
 * pricing-blocking reason, and the vendor agreement ticked. Reasons outside
 * pricing (stock, approval, branch/vendor off) do not block saving terms.
 */
export function canSavePricing(
  preview: PricingPreview | null,
  vendorAgreed: boolean
): boolean {
  if (!preview || !vendorAgreed) return false;
  return !preview.reasons.some((reason) =>
    [
      'shelf_unverified',
      'above_shelf',
      'margin_below_min',
      'promotion_mismatch',
    ].includes(reason)
  );
}

export function otherReasonLabels(preview: PricingPreview | null): string[] {
  if (!preview) return [];
  return preview.reasons
    .filter(
      (reason) =>
        ![
          'shelf_unverified',
          'above_shelf',
          'margin_below_min',
          'promotion_mismatch',
        ].includes(reason)
    )
    .map((reason) => reasonMeta(reason).label);
}

/**
 * Approve needs vendor-accepted pricing terms (server 409 PRICING_REQUIRED)
 * and a verified shelf price (the server only returns `shelf` when verified;
 * `pos_live` rows may carry verifiedAt null). Opens A4 instead of approving.
 */
export function needsPricingFirst(row: {
  shelf: { priceMinor: number } | null;
  agreement: { model: string; vendorAcceptedAt: string | null } | null;
}): boolean {
  return !row.shelf || !row.agreement?.model || !row.agreement.vendorAcceptedAt;
}

/** Pre-fill the drawer from the saved agreement so admins edit, not retype. */
export function formFromAgreement(agreement: AgreementView | null | undefined): PricingFormState {
  if (!agreement?.model) return EMPTY_PRICING_FORM;
  const rate = agreement.ratePct === null || agreement.ratePct === undefined ? '' : String(agreement.ratePct);
  if (agreement.model === 'commission_pct') return { ...EMPTY_PRICING_FORM, model: 'commission_pct', ratePct: rate };
  if (agreement.model === 'commission_fixed')
    return { ...EMPTY_PRICING_FORM, model: 'commission_fixed', fixedNaira: koboToNairaInput(agreement.fixedMinor) };
  const usesPct = agreement.markupMinor === null || agreement.markupMinor === undefined;
  return {
    ...EMPTY_PRICING_FORM,
    model: 'trade_markup',
    tradeNaira: koboToNairaInput(agreement.tradeMinor),
    markupMode: usesPct && rate ? 'pct' : 'naira',
    markupPct: usesPct ? rate : '',
    markupNaira: usesPct ? '' : koboToNairaInput(agreement.markupMinor),
  };
}
