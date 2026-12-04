'use client';
import Image from 'next/image';
import type { CSSProperties } from 'react';
import { money } from '@/components/Merchandising/offers';
import { packRate, packRateApplied, type PlanningOffer } from '@/lib/occasionBudgetPlan';
import type { FineCategoryId } from '@/lib/occasionCategories';
import type { SavingIdea, SavingKind, SavingMatch } from '@/lib/occasionSavings';
import { CATEGORY_ICONS } from '../categoryIcons';

const KIND: Record<SavingKind, { label: string; tone: string }> = {
  brand: { label: 'Cheaper brand', tone: 'bg-[#fff8ec] text-[#7c1d1d]' },
  size: { label: 'Bigger bottle', tone: 'bg-[#163a30]/10 text-[#163a30]' },
  merge: { label: 'Brand you already have', tone: 'bg-[#163a30]/10 text-[#163a30]' },
  case: { label: 'Case deal', tone: 'bg-[#fff8ec] text-[#7c1d1d]' },
};

/** How close the swap stays to the original drink (brand/merge swaps only;
 * size and case keep the same product). */
const MATCH: Record<SavingMatch, string> = { product: '', subcategory: 'Same style', brand: 'Same brand', other: 'Different style' };

/** Swap timeline (ms after the card's own start delay). The parent applies
 * the patch once the last card reaches `SWAP_MS`. */
export const SWAP_MS = 650;
const OUT = 0, FLASH = 260, COLLAPSE = 470;

const count = (units: number) => units.toLocaleString('en-NG');
const at = (delay: number, ms: number): CSSProperties => ({ transitionDelay: `${delay + ms}ms` });

/** Bottle tile. The bottle being replaced is muted; the one it becomes sits
 * on a green "shelf" so the eye lands on what the customer gets. */
function Bottle({ offer, chosen }: { offer: PlanningOffer; chosen: boolean }) {
  const Icon = CATEGORY_ICONS[offer.key as FineCategoryId];
  const tile = `flex aspect-square w-full max-w-[7.5rem] items-center justify-center rounded-2xl ${chosen ? 'bg-[#163a30]/[0.06] ring-1 ring-[#163a30]/20' : 'bg-gray-50 ring-1 ring-gray-100'}`;
  return <span className={tile}>
    {offer.image
      ? <Image src={offer.image} alt="" width={112} height={112} className={`h-[82%] w-[82%] object-contain mix-blend-multiply ${chosen ? '' : 'opacity-60 grayscale-[40%]'}`} />
      : Icon && <Icon aria-hidden="true" className={`h-9 w-9 ${chosen ? 'text-[#163a30]' : 'text-gray-400'}`} />}
  </span>;
}

function Side({ offer, amount, note, chosen }: { offer: PlanningOffer; amount: string; note?: string; chosen: boolean }) {
  return <div className="flex min-w-0 flex-1 flex-col items-center text-center">
    <Bottle offer={offer} chosen={chosen} />
    <p title={offer.name} className={`mt-2 line-clamp-2 min-h-[2.5rem] text-xs leading-5 ${chosen ? 'font-semibold text-gray-900' : 'font-medium text-gray-500'}`}>{offer.name}</p>
    <p className="mt-0.5 text-[11px] tabular-nums text-gray-500">{amount}</p>
    <p className={`text-xs tabular-nums ${chosen ? 'font-bold text-[#163a30]' : 'text-gray-400'}`}>
      {note ?? <><span className={`text-xs ${chosen ? '' : 'line-through decoration-gray-300'}`}>{money(offer.price)}</span> <span className="text-[10px] font-normal text-gray-400">each</span></>}
    </p>
  </div>;
}

type Props = {
  idea: SavingIdea;
  /** Within budget on its own ("this alone gets you within budget"). */
  closes: boolean;
  /** Playing the swap animation, starting after `delay` ms. */
  leaving: boolean;
  delay: number;
  disabled: boolean;
  onSwap: () => void;
};

/** One "Ways to save" idea as a visual swap: FROM bottle → TO bottle with the
 * saving up top. While `leaving`, the FROM bottle slides out left, the TO
 * bottle slides into its place, a "Saved" flash shows and the card collapses
 * — CSS transitions only, none under `prefers-reduced-motion`. */
export default function SwapIdeaCard({ idea, closes, leaving, delay, disabled, onSwap }: Props) {
  const isCase = idea.kind === 'case';
  // A case idea is either whole case SKUs or reaching the pack-rate threshold.
  const rate = isCase && packRateApplied(idea.to, idea.toUnits) ? packRate(idea.to) : null;
  const kind = rate ? { ...KIND.case, label: 'Pack price' } : KIND[idea.kind];
  const pack = idea.from.packSize && idea.from.packSize > 1 ? idea.from.packSize : undefined;
  const fromAmount = `${count(idea.fromUnits)} × ${idea.from.volumeMl}ml`;
  const toAmount = isCase
    ? `${count(idea.toUnits)} × ${idea.to.volumeMl}ml ${rate ? 'at pack price' : 'in cases'}`
    : `${idea.kind === 'merge' ? '+' : ''}${count(idea.toUnits)} × ${idea.to.volumeMl}ml`;
  const caseNote = rate ? `${money(rate.unitPrice)} each` : isCase && pack ? `${count(Math.round(idea.toUnits / pack))} ${idea.toUnits / pack === 1 ? 'case' : 'cases'} of ${pack}` : undefined;
  const motion = 'transition-all duration-300 ease-out motion-reduce:transition-none';

  const matchNote = MATCH[idea.match];
  return <li aria-busy={leaving}
    className={`relative flex w-[82%] max-w-xs shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-[0_1px_2px_rgba(22,58,48,0.06)] sm:w-auto sm:max-w-none ${motion} motion-safe:animate-[dh-swap-in_320ms_ease-out_backwards] ${leaving ? 'pointer-events-none scale-95 opacity-0' : ''}`}
    style={leaving ? at(delay, COLLAPSE) : undefined}>
    <div className="flex items-start justify-between gap-2 px-3.5 pt-3">
      <p className="min-w-0 text-[11px] font-semibold leading-4 text-gray-900">
        {idea.label}
        {matchNote && <span className={`mt-0.5 block text-[11px] font-medium ${idea.match === 'other' ? 'text-[#7c1d1d]' : 'text-[#163a30]'}`}>
          <span aria-hidden="true" className={`mr-1 inline-block h-1.5 w-1.5 rounded-full align-middle ${idea.match === 'other' ? 'bg-[#7c1d1d]' : 'bg-[#163a30]'}`} />{matchNote}
        </span>}
      </p>
      <span className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold uppercase leading-4 tracking-wide ${kind.tone}`}>{kind.label}</span>
    </div>

    <div className="relative mt-3 flex items-start gap-1.5 px-3.5">
      <div className={`flex min-w-0 flex-1 ${motion} ${leaving ? '-translate-x-10 opacity-0' : ''}`} style={leaving ? at(delay, OUT) : undefined}>
        <Side offer={idea.from} amount={fromAmount} note={isCase ? 'bought as singles' : undefined} chosen={false} />
      </div>
      <span aria-hidden="true" className={`mt-[2.6rem] flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-sm font-black text-[#7c1d1d] shadow ring-1 ring-gray-200 ${motion} ${leaving ? 'opacity-0' : ''}`} style={leaving ? at(delay, OUT) : undefined}>→</span>
      <div className={`flex min-w-0 flex-1 ${motion} ${leaving ? '-translate-x-[60%] scale-105' : ''}`} style={leaving ? at(delay, OUT) : undefined}>
        <Side offer={idea.to} amount={toAmount} note={caseNote} chosen />
      </div>
      <span aria-hidden={!leaving} className={`pointer-events-none absolute inset-x-0 top-[3.2rem] mx-auto w-max rounded-full bg-[#163a30] px-3 py-1 text-sm font-black text-white shadow-lg ${motion} ${leaving ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0'}`}
        style={leaving ? at(delay, FLASH) : undefined}>
        {idea.saving >= 1 ? `Saved ${money(Math.round(idea.saving))}` : 'Done'}
      </span>
    </div>

    <div className="mt-auto pt-3">
      {closes && <p className="mx-3.5 mb-2 rounded-lg bg-[#163a30]/[0.06] px-2 py-1 text-center text-[11px] font-semibold text-[#163a30]">This alone gets you within budget</p>}
      <div className="flex items-center justify-between gap-3 border-t border-dashed border-gray-200 bg-[#fbfaf7] px-3.5 py-3">
        <p className="min-w-0 leading-tight">
          <span className="block text-[10px] font-semibold uppercase leading-4 tracking-wide text-gray-500">{idea.saving >= 1 ? 'You save' : 'Same price'}</span>
          <span className="block text-lg font-black leading-6 tabular-nums text-[#163a30]">
            {idea.saving >= 1 ? money(Math.round(idea.saving)) : `+${count(idea.toUnits - idea.fromUnits)} free`}
          </span>
        </p>
        <button type="button" onClick={onSwap} disabled={disabled}
          aria-label={`${rate ? 'Use pack price' : isCase ? 'Use cases' : 'Swap'}: ${idea.from.name} to ${idea.to.name}`}
          className="min-h-[44px] shrink-0 rounded-xl bg-[#163a30] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#0f2a22] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#163a30] disabled:cursor-wait disabled:opacity-60">
          {rate ? 'Use pack price' : isCase ? 'Use cases' : 'Swap'}
        </button>
      </div>
    </div>
  </li>;
}
