'use client';
import Image from 'next/image';
import { money } from '@/components/Merchandising/offers';
import { packRate, packRateApplied, packSaving, packSplit, productLineCost, type PlanningOffer } from '@/lib/occasionBudgetPlan';
import type { FineCategoryId } from '@/lib/occasionCategories';
import { CATEGORY_ICONS } from '../categoryIcons';
import QuantityInput from './QuantityInput';

const stepperButton = 'flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-lg border text-lg font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40';

function BottleImage({ offer }: { offer: PlanningOffer }) {
  const Icon = CATEGORY_ICONS[offer.key as FineCategoryId];
  const frame = 'flex h-24 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white ring-1 ring-gray-200 sm:h-28 sm:w-24';
  if (offer.image) return <span className={frame}>
    <Image src={offer.image} alt={offer.name} width={96} height={112} className="h-full w-full object-contain p-1.5" />
  </span>;
  return <span aria-hidden="true" className={`${frame} bg-[#fff8ec] text-[#7c1d1d] ring-0`}>{Icon && <Icon className="h-10 w-10" />}</span>;
}

type Props = {
  offer: PlanningOffer;
  units: number;
  /** False for the last brand in the category (one must stay). */
  canRemove: boolean;
  onRemove: () => void;
  /** Set this brand's quantity (stepper, typed, or "add N more"). */
  onUnits: (units: number) => void;
  /** Switch to another size of the same product (`offer.sizes`). */
  onSize?: (size: PlanningOffer) => void;
};

/** 700 → "70cl", 1000 → "1L", 1500 → "1.5L", 330 → "33cl". */
export function volumeLabel(ml: number): string {
  if (ml >= 1000) return `${Number((ml / 1000).toFixed(2))}L`;
  return ml % 10 === 0 ? `${ml / 10}cl` : `${ml}ml`;
}

/** One chosen brand on the build step: a large bottle image, name, size and
 * price (with the pack price when the product has one), a stepper with a
 * typeable quantity, and the line subtotal — at the pack price once the line
 * reaches it, with the normal price struck through. */
export default function ChosenBrandRow({ offer, units, canRemove, onRemove, onUnits, onSize }: Props) {
  const rate = packRate(offer);
  const cost = productLineCost(offer, units);
  const full = units * offer.price;
  const rateOn = packRateApplied(offer, units);
  const cases = packSplit(offer, units);
  const caseSaving = packSaving(offer);
  // Nudge only when the pack price is within reach (at most half a pack away).
  const nudge = rate && offer.price > 0 && units < rate.threshold && rate.threshold - units <= Math.ceil(rate.threshold / 2) && rate.threshold <= offer.stock;

  return <li className="px-4 py-4 sm:px-5">
    <div className="flex items-start gap-3">
      <BottleImage offer={offer} />
      <div className="min-w-0 flex-1">
        <p className="line-clamp-3 text-sm font-bold leading-5 text-gray-950">{offer.name}</p>
        <p className="mt-0.5 text-xs text-gray-500">{offer.sizeLabel ?? `${offer.volumeMl}ml`}{offer.price > 0 ? ` · ${money(offer.price)} each` : ''}</p>
        <div className="mt-1.5 flex flex-wrap gap-1">
          {rate && <span className="whitespace-nowrap rounded-full bg-[#163a30]/10 px-2 py-0.5 text-[11px] font-semibold text-[#163a30]">{money(rate.unitPrice)} from {rate.threshold}</span>}
          {caseSaving > 0 && <span className="whitespace-nowrap rounded-full bg-[#fff8ec] px-2 py-0.5 text-[11px] font-semibold text-[#7c1d1d]">Case of {offer.packSize} {money(offer.packPrice as number)}</span>}
        </div>
      </div>
      {canRemove && <button type="button" onClick={onRemove} aria-label={`Remove ${offer.name}`} title="Remove this brand"
        className="-mr-2 -mt-2 flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full text-xl leading-none text-gray-400 hover:bg-gray-100 hover:text-gray-700">×</button>}
    </div>
    {onSize && offer.sizes && offer.sizes.length > 1 && <div className="mt-3" role="group" aria-label={`${offer.name} size`}>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Size</p>
      <div className="mt-1.5 flex flex-wrap gap-2">
        {offer.sizes.map(size => {
          const current = size.id === offer.id;
          return <button key={size.id} type="button" aria-pressed={current} disabled={current} onClick={() => onSize(size)}
            className={`min-h-[44px] rounded-full border px-3 text-xs font-semibold tabular-nums ${current ? 'border-[#7c1d1d] bg-[#7c1d1d] text-white' : 'border-gray-200 bg-white text-gray-700 hover:border-[#7c1d1d]/40'}`}>
            {size.sizeLabel ?? volumeLabel(size.volumeMl)}{size.price > 0 ? ` · ${money(size.price)}` : ''}
          </button>;
        })}
      </div>
    </div>}
    <div className="flex flex-col">
      <div className="mt-3 flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
        <div className="flex items-center gap-1 rounded-xl border border-gray-200 bg-white p-1" role="group" aria-label={`${offer.name} quantity`}>
          <button type="button" aria-label={`Decrease ${offer.name}`} className={`${stepperButton} border-gray-200 text-gray-700 hover:bg-gray-50`}
            disabled={units <= 0} onClick={() => onUnits(units - 1)}>−</button>
          <QuantityInput value={units} max={offer.stock} label={`${offer.name} quantity`} className="text-[16px]" onCommit={onUnits} />
          <button type="button" aria-label={`Increase ${offer.name}`} className={`${stepperButton} border-[#7c1d1d] bg-[#7c1d1d] text-white hover:bg-[#571419]`}
            disabled={units >= offer.stock} onClick={() => onUnits(units + 1)}>+</button>
        </div>
        {offer.price > 0 && <div className="ml-auto min-w-0 text-right">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Subtotal</p>
          <p className="text-base font-black tabular-nums leading-6 text-gray-950 sm:text-lg">
            {cost < full && <s className="block text-xs font-semibold leading-4 text-gray-400">{money(full)}</s>}
            {money(cost)}
          </p>
          {rateOn && <p className="text-[11px] font-semibold leading-4 text-[#163a30]"><span className="hidden text-[11px] xl:inline">Pack price · you save </span><span className="text-[11px] xl:hidden">Saves </span>{money(full - cost)}</p>}
          {!rateOn && cases && cases.packs > 0 && <p className="text-[11px] font-semibold leading-4 text-[#163a30]">
            {cases.packs} case{cases.packs === 1 ? '' : 's'}{cases.bottles > 0 ? ` + ${cases.bottles}` : ''} · you save {money(full - cost)}
          </p>}
        </div>}
      </div>

      {nudge && <button type="button" onClick={() => onUnits(rate.threshold)}
        className="mt-2 min-h-[44px] self-start rounded-lg bg-[#fff8ec] px-3 text-left text-xs font-semibold text-[#7c1d1d] hover:bg-[#fdeccc]">
        Add {rate.threshold - units} more for the pack price — {money(rate.unitPrice)} each
      </button>}
      {units >= offer.stock && <p className="mt-2 text-[11px] font-semibold text-amber-700">All {offer.stock} in stock — add another brand for more</p>}
    </div>
  </li>;
}
