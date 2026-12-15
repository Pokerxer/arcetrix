'use client';
// A4 — Pricing drawer. Live breakdown comes ONLY from POST …/pricing/preview;
// the client never computes margin. Also records the verified shelf price.
import { useEffect, useMemo, useState } from 'react';
import { Button, Drawer } from 'rizzui';
import { PiXBold } from 'react-icons/pi';
import toast from 'react-hot-toast';
import { pickupAdminApi } from './api';
import { describePickupError } from './errors';
import {
  formatDateTime,
  formatKobo,
  koboToNairaInput,
  nairaInputToKobo,
} from './format';
import { SHELF_SOURCE_LABELS, shelfSourceLabel } from './labels';
import {
  buildPricingTerms,
  canSavePricing,
  EMPTY_PRICING_FORM,
  formFromAgreement,
  otherReasonLabels,
  pricingBlockers,
  type PricingFormState,
} from './pricing-form';
import type { PricingModel, ShelfSource, VariantRow } from './types';
import { inputClass, ReasonDialog } from './ui';
import { usePricingPreview } from './use-pricing-preview';

export default function PricingDrawer({
  token,
  tenantId,
  shopId,
  branchName,
  row,
  onClose,
  onSaved,
  onShelfSaved,
}: {
  token: string;
  tenantId: string;
  shopId: string;
  branchName: string;
  row: VariantRow | null;
  onClose: () => void;
  onSaved: (row: VariantRow) => void;
  onShelfSaved: () => Promise<void> | void;
}) {
  const [form, setForm] = useState<PricingFormState>(EMPTY_PRICING_FORM);
  const [agreed, setAgreed] = useState(false);
  const [pending, setPending] = useState<null | 'pricing' | 'shelf'>(null);
  const [shelf, setShelf] = useState({
    price: '',
    source: 'field_check' as ShelfSource,
    promo: '',
    promoEndsAt: '',
  });
  const [shelfError, setShelfError] = useState<string | null>(null);

  useEffect(() => {
    setForm(formFromAgreement(row?.agreement));
    setAgreed(false);
    setShelfError(null);
    setShelf({
      price: koboToNairaInput(row?.shelf?.priceMinor),
      source: 'field_check',
      promo: '',
      promoEndsAt: '',
    });
  }, [row?.variantKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const built = useMemo(() => buildPricingTerms(form), [form]);
  const terms = built.ok ? built.terms : null;
  const { preview, stalePreview, loading, error } = usePricingPreview(
    token,
    tenantId,
    shopId,
    row?.variantKey ?? null,
    terms
  );
  const shown = preview ?? stalePreview;
  const blockers = pricingBlockers(preview, agreed);
  const saveAllowed = built.ok && !loading && canSavePricing(preview, agreed);

  if (!row)
    return (
      <Drawer isOpen={false} onClose={onClose} placement="right">
        <span />
      </Drawer>
    );
  const current = row;
  const title = `${current.productName} ${current.sizeLabel}${current.packLabel ? ` ${current.packLabel}` : ''}`;

  async function savePricing(reason: string) {
    if (!terms) return;
    try {
      const saved = await pickupAdminApi.savePricing(
        token,
        tenantId,
        shopId,
        current.variantKey,
        {
          ...terms,
          vendorAcceptedAt: new Date().toISOString(),
          reason,
        }
      );
      toast.success('Pricing saved.');
      setPending(null);
      onSaved(saved);
    } catch (err) {
      throw new Error(describePickupError(err));
    }
  }

  function startShelf() {
    const priceMinor = nairaInputToKobo(shelf.price);
    if (priceMinor === null || priceMinor <= 0)
      return setShelfError('Enter the shelf price in ₦.');
    if (shelf.promo.trim()) {
      const promo = nairaInputToKobo(shelf.promo);
      if (promo === null || promo <= 0)
        return setShelfError(
          'Enter the promotion price in ₦, or leave it blank.'
        );
      if (!shelf.promoEndsAt)
        return setShelfError('A promotion needs an end date.');
    }
    setShelfError(null);
    setPending('shelf');
  }

  async function saveShelf(reason: string) {
    const priceMinor = nairaInputToKobo(shelf.price) as number;
    const promoMinor = shelf.promo.trim()
      ? (nairaInputToKobo(shelf.promo) as number)
      : undefined;
    try {
      await pickupAdminApi.saveShelf(
        token,
        tenantId,
        shopId,
        current.variantKey,
        {
          priceMinor,
          source: shelf.source,
          ...(promoMinor !== undefined
            ? {
                promoMinor,
                promoEndsAt: new Date(
                  `${shelf.promoEndsAt}T23:59:59+01:00`
                ).toISOString(),
              }
            : {}),
          reason,
        }
      );
      toast.success('Shelf price recorded.');
      setPending(null);
      await onShelfSaved();
    } catch (err) {
      throw new Error(describePickupError(err));
    }
  }

  const setModel = (model: PricingModel) => setForm({ ...form, model });
  const radio = (model: PricingModel, label: string) => (
    <label className="flex min-h-10 items-center gap-2 text-sm">
      <input
        type="radio"
        name="pickup-pricing-model"
        checked={form.model === model}
        onChange={() => setModel(model)}
      />
      {label}
    </label>
  );

  return (
    <Drawer
      isOpen
      onClose={onClose}
      placement="right"
      size="md"
      containerClassName="w-full sm:max-w-[480px]"
    >
      <div className="flex h-full flex-col bg-white">
        <header className="flex items-start justify-between gap-3 border-b px-5 py-4">
          <div className="min-w-0">
            <p className="truncate text-base font-semibold text-gray-900">
              Pricing · {title}
            </p>
            <p className="text-xs text-gray-500">{branchName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded p-1 text-gray-500 hover:bg-gray-100"
          >
            <PiXBold />
          </button>
        </header>
        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-4">
          <fieldset className="space-y-1">
            <legend className="text-sm font-semibold text-gray-900">
              Pricing model
            </legend>
            {radio('commission_pct', 'Commission — percentage')}
            {radio('commission_fixed', 'Commission — fixed ₦ per unit')}
            {radio('trade_markup', 'Trade price + markup')}
          </fieldset>

          {form.model === 'commission_pct' && (
            <label className="block text-sm">
              Commission (%)
              <input
                inputMode="decimal"
                className={`mt-1 ${inputClass}`}
                value={form.ratePct}
                onChange={(e) => setForm({ ...form, ratePct: e.target.value })}
                placeholder="7.5"
              />
            </label>
          )}
          {form.model === 'commission_fixed' && (
            <label className="block text-sm">
              Commission per unit (₦)
              <input
                inputMode="decimal"
                className={`mt-1 ${inputClass}`}
                value={form.fixedNaira}
                onChange={(e) =>
                  setForm({ ...form, fixedNaira: e.target.value })
                }
                placeholder="1,500"
              />
            </label>
          )}
          {form.model === 'trade_markup' && (
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-sm">
                Trade price / payout (₦)
                <input
                  inputMode="decimal"
                  className={`mt-1 ${inputClass}`}
                  value={form.tradeNaira}
                  onChange={(e) =>
                    setForm({ ...form, tradeNaira: e.target.value })
                  }
                  placeholder="18,500"
                />
              </label>
              {form.markupMode === 'pct' ? (
                <label className="block text-sm">
                  Markup (%)
                  <input
                    inputMode="decimal"
                    className={`mt-1 ${inputClass}`}
                    value={form.markupPct}
                    onChange={(e) => setForm({ ...form, markupPct: e.target.value })}
                    placeholder="8"
                  />
                </label>
              ) : (
                <label className="block text-sm">
                  Markup (₦)
                  <input
                    inputMode="decimal"
                    className={`mt-1 ${inputClass}`}
                    value={form.markupNaira}
                    onChange={(e) => setForm({ ...form, markupNaira: e.target.value })}
                    placeholder="1,500"
                  />
                </label>
              )}
              <fieldset className="col-span-2 flex gap-4 text-sm">
                <legend className="sr-only">Markup type</legend>
                <label className="flex min-h-10 items-center gap-2">
                  <input type="radio" name="pickup-markup-mode" checked={form.markupMode === 'naira'} onChange={() => setForm({ ...form, markupMode: 'naira' })} />
                  Markup in ₦
                </label>
                <label className="flex min-h-10 items-center gap-2">
                  <input type="radio" name="pickup-markup-mode" checked={form.markupMode === 'pct'} onChange={() => setForm({ ...form, markupMode: 'pct' })} />
                  Markup in %
                </label>
              </fieldset>
            </div>
          )}
          {!built.ok &&
            (form.ratePct ||
              form.fixedNaira ||
              form.tradeNaira ||
              form.markupNaira ||
              form.markupPct) && (
              <p className="text-sm text-red-700">{built.error}</p>
            )}

          <section
            className="space-y-2 rounded-xl border p-3 text-sm"
            aria-live="polite"
          >
            <h3 className="font-semibold text-gray-900">
              Breakdown (from server)
            </h3>
            {!terms ? (
              <p className="text-gray-500">
                Enter terms to see the pickup price, payout and margin.
              </p>
            ) : error ? (
              <p role="alert" className="text-red-700">
                Preview failed: {error}
              </p>
            ) : !shown ? (
              <p className="text-gray-500">Calculating…</p>
            ) : (
              <dl className={`space-y-1 ${loading ? 'opacity-50' : ''}`}>
                {[
                  [
                    'Shelf price (verified)',
                    shown.shelfPriceMinor === null
                      ? 'not verified'
                      : formatKobo(shown.shelfPriceMinor),
                  ],
                  [
                    'Customer pickup total',
                    `${formatKobo(shown.pickupPriceMinor)}${shown.cappedByShelf ? ' (capped at shelf)' : ''}`,
                  ],
                  ['− Vendor payout', formatKobo(shown.vendorPayoutMinor)],
                  ['= Platform retains', formatKobo(shown.commissionMinor)],
                  [
                    '− Payment processing (est.)',
                    formatKobo(shown.feeEstimateMinor),
                  ],
                  ['= Est. DH net margin', formatKobo(shown.netMarginMinor)],
                  ['Minimum margin (config)', formatKobo(shown.minMarginMinor)],
                ].map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-3">
                    <dt className="text-gray-600">{label}</dt>
                    <dd className="font-medium tabular-nums">{value}</dd>
                  </div>
                ))}
                <p className="pt-1 text-xs text-gray-500">
                  Fee is an estimate until the provider reports the actual fee.
                </p>
                {otherReasonLabels(shown).length > 0 && (
                  <p className="text-xs text-amber-800">
                    Also not eligible yet: {otherReasonLabels(shown).join(', ')}
                    .
                  </p>
                )}
              </dl>
            )}
          </section>

          <section className="space-y-3 rounded-xl border p-3 text-sm">
            <h3 className="font-semibold text-gray-900">
              Shelf price at {branchName}
            </h3>
            <p className="text-xs text-gray-600">
              {current.shelf
                ? `${formatKobo(current.shelf.priceMinor)} · ${current.shelf.verifiedAt ? `verified ${formatDateTime(current.shelf.verifiedAt)}` : 'verified'}${current.agreement ? ` · current terms v${current.agreement.version}` : ''} · ${shelfSourceLabel(current.shelf.source)}`
                : 'No shelf price recorded for this exact variant and pack.'}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                Shelf price (₦)
                <input
                  inputMode="decimal"
                  className={`mt-1 ${inputClass}`}
                  value={shelf.price}
                  onChange={(e) =>
                    setShelf({ ...shelf, price: e.target.value })
                  }
                />
              </label>
              <label className="block">
                Source
                <select
                  className={`mt-1 ${inputClass}`}
                  value={shelf.source}
                  onChange={(e) =>
                    setShelf({
                      ...shelf,
                      source: e.target.value as ShelfSource,
                    })
                  }
                >
                  {Object.entries(SHELF_SOURCE_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                Promotion price (₦, optional)
                <input
                  inputMode="decimal"
                  className={`mt-1 ${inputClass}`}
                  value={shelf.promo}
                  onChange={(e) =>
                    setShelf({ ...shelf, promo: e.target.value })
                  }
                />
              </label>
              <label className="block">
                Promotion ends
                <input
                  type="date"
                  className={`mt-1 ${inputClass}`}
                  value={shelf.promoEndsAt}
                  onChange={(e) =>
                    setShelf({ ...shelf, promoEndsAt: e.target.value })
                  }
                />
              </label>
            </div>
            {shelfError && (
              <p role="alert" className="text-red-700">
                {shelfError}
              </p>
            )}
            <Button size="sm" variant="outline" onClick={startShelf}>
              Record shelf price
            </Button>
          </section>
        </div>
        <footer className="space-y-3 border-t px-5 py-4">
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
            />
            <span>
              Vendor has agreed to the{' '}
              {preview ? formatKobo(preview.vendorPayoutMinor) : ''} payout per
              unit (required to save)
            </span>
          </label>
          {terms && blockers.length > 0 && (
            <ul
              id="pickup-pricing-blockers"
              className="space-y-1 text-sm text-red-700"
            >
              {blockers.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              disabled={!saveAllowed}
              aria-describedby={
                blockers.length ? 'pickup-pricing-blockers' : undefined
              }
              onClick={() => setPending('pricing')}
            >
              Save pricing
            </Button>
          </div>
        </footer>
      </div>
      <ReasonDialog
        open={pending === 'pricing'}
        title="Save pickup pricing?"
        confirmLabel="Save pricing"
        onCancel={() => setPending(null)}
        onConfirm={savePricing}
      >
        <p>
          Creates a new agreement version for {title} at {branchName}. Existing
          reservations keep their agreed prices.
        </p>
      </ReasonDialog>
      <ReasonDialog
        open={pending === 'shelf'}
        title="Record shelf price?"
        confirmLabel="Record price"
        onCancel={() => setPending(null)}
        onConfirm={saveShelf}
      >
        <p>
          Pickup can never cost more than this shelf price. Say how it was
          checked.
        </p>
      </ReasonDialog>
    </Drawer>
  );
}
