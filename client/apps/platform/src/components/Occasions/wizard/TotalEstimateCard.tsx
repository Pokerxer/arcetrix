import { money } from '@/components/Merchandising/offers';
import { budgetCap } from '@/lib/occasionBudgetPlan';
import type { WizardState } from '@/lib/wizardState';
import type { WizardCatalogue } from './wizardSteps';

type BudgetBlock = { label: string; cap: number; over: number };

type Props = {
  /** Total units in the plan (steppers and forced water included). */
  units: number;
  footnote: string;
  /** Optional catalogue-sample cost — omitted on the quantity-only steps. */
  cost?: number;
  unpriced?: number;
  budget?: BudgetBlock;
  /** Guests the cost is shared across — shows "≈ ₦X per guest". */
  guests?: number;
  /** Case pricing already folded into the cost — shown as a saving. */
  savings?: number;
};

/** The estimate summary shared by the types and categories steps. With a cost
 * it shows three stat blocks, a budget meter and a verdict badge; without one
 * it is a quantity-only summary. Quantities are never reduced to fit a
 * budget — the meter just shows the gap honestly. */
export default function TotalEstimateCard({ units, footnote, cost, unpriced = 0, budget, guests, savings = 0 }: Props) {
  const priced = cost !== undefined;
  const cap = budget?.cap;
  const over = budget?.over ?? 0;
  // One meter scale covers the larger of cost and cap, so overflow is visible
  // as its own segment instead of clipping.
  const scale = Math.max(cost ?? 0, cap ?? 0) || 1;
  const within = Math.min(cost ?? 0, cap ?? cost ?? 0);
  const pct = (value: number) => `${Math.max(0, Math.min(100, Math.round(value / scale * 100)))}%`;
  return <div className="mt-3 rounded-2xl border border-[#dfcfb8] bg-[#fff8ec] p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#7c1d1d]">Your list estimate</p>
      {priced && budget && (over > 0
        ? <span className="rounded-full bg-red-100 px-3 py-1 text-[11px] font-bold text-red-700">{money(over)} over budget</span>
        : <span className="rounded-full bg-[#163a30]/10 px-3 py-1 text-[11px] font-bold text-[#163a30]">Within budget</span>)}
    </div>
    <div className={priced ? 'mt-3 grid grid-cols-2 gap-x-3 gap-y-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-1' : 'mt-3'}>
      <div>
        <p className="text-xl font-black tabular-nums leading-7 text-gray-950 sm:text-2xl">≈ {units.toLocaleString('en-NG')}</p>
        <p className="mt-1 text-[11px] font-semibold uppercase tracking-wide text-gray-500">Total units</p>
      </div>
      {priced && <>
        <div>
          <p className="text-xl font-black tabular-nums leading-7 text-gray-950 sm:text-2xl">{money(cost)}</p>
          <p className="mt-1 text-[11px] font-semibold uppercase tracking-wide text-gray-500">Catalogue sample{unpriced > 0 ? ` · ${unpriced} drink${unpriced === 1 ? '' : 's'} unpriced` : ''}</p>
        </div>
        {budget && <div>
          <p className="text-xl font-black tabular-nums leading-7 text-gray-950 sm:text-2xl">{money(budget.cap)}</p>
          <p className="mt-1 truncate text-[11px] font-semibold uppercase tracking-wide text-gray-500">{budget.label}</p>
        </div>}
      </>}
    </div>
    {priced && cost > 0 && ((guests ?? 0) > 0 || savings > 0) && <p className="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
      {(guests ?? 0) > 0 && <span className="rounded-full bg-white px-3 py-1 text-gray-800 ring-1 ring-[#dfcfb8]">≈ {money(Math.round(cost / (guests as number)))} per guest</span>}
      {savings > 0 && <span className="rounded-full bg-[#163a30]/10 px-3 py-1 text-[#163a30]">Case pricing saves {money(savings)}</span>}
    </p>}
    {priced && cap !== undefined && cost > 0 && <div className="mt-4">
      <div className="flex h-2 overflow-hidden rounded-full bg-gray-200" role="img"
        aria-label={`Catalogue estimate ${money(cost)} against a ${money(cap)} budget${over > 0 ? `, ${money(over)} over` : ''}`}>
        <span className={over > 0 ? 'bg-[#163a30]' : 'bg-[#7c1d1d]'} style={{ width: pct(within) }} />
        {over > 0 && <span className="bg-red-600" style={{ width: pct(over) }} />}
      </div>
      <div className="mt-1.5 flex flex-wrap justify-between gap-2 text-[11px] font-medium text-gray-500">
        <span className="flex items-center gap-1"><span className={`h-2 w-2 rounded-full ${over > 0 ? 'bg-[#163a30]' : 'bg-[#7c1d1d]'}`} aria-hidden="true" />Catalogue {money(cost)}</span>
        <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-gray-300" aria-hidden="true" />Budget {money(cap)}</span>
      </div>
    </div>}
    <p className="mt-3 text-xs leading-5 text-gray-600">{footnote}</p>
  </div>;
}

/** The cost props for the types/categories steps: the shell's running
 * estimate (light — no brands shown yet) plus the budget meter. */
export function estimateCardProps(state: WizardState, catalogue?: WizardCatalogue): Pick<Props, 'cost' | 'unpriced' | 'guests' | 'budget' | 'savings'> {
  const estimate = catalogue?.estimate;
  if (!estimate || !(estimate.cost > 0)) return {};
  const cost = Math.round(estimate.cost);
  const cap = budgetCap(state.budgetAmount, state.budgetRange);
  return { cost, unpriced: estimate.unpriced.length, guests: state.occasion === 'gifting' ? 0 : Number(state.guests) || 0, savings: estimate.savings,
    budget: cap !== undefined ? { label: 'Your budget', cap, over: Math.max(0, cost - cap) } : undefined };
}
