import { money } from '@/components/Merchandising/offers';
import type { WizardCatalogue } from './wizardSteps';

type Props = { estimate?: WizardCatalogue['estimate']; guests: number; pricing?: boolean; className?: string };

/** The light running estimate — "≈ ₦X total · ₦Y per guest" — shared by the
 * sidebar, mobile bar sheet and review. Catalogue-sample prices for the
 * brands shown; drinks without a sampled price are counted, never guessed. */
export default function RunningEstimate({ estimate, guests, pricing, className = '' }: Props) {
  if (!estimate) return null;
  const { cost, unpriced } = estimate;
  if (!(cost > 0)) return pricing ? <p className={`text-xs text-gray-500 ${className}`} role="status">Estimated cost: ₦ — checking catalogue prices…</p> : null;
  return <div className={`rounded-xl border border-[#dfcfb8] bg-[#fff8ec] px-3 py-2.5 ${className}`}>
    <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Estimated cost</p>
    <p className="mt-0.5 text-lg font-black tabular-nums text-[#7c1d1d]">≈ {money(Math.round(cost))}
      {guests > 0 && <span className="ml-1.5 text-xs font-semibold text-gray-600">· ≈ {money(Math.round(cost / guests))} per guest</span>}
    </p>
    {(unpriced.length > 0 || pricing) && <p className="mt-0.5 text-[11px] text-gray-500">{pricing ? 'Still checking some prices · ' : ''}{unpriced.length > 0 ? `${unpriced.length} drink${unpriced.length === 1 ? '' : 's'} not priced yet` : ''}</p>}
  </div>;
}

/** Mobile-bar text: "≈ ₦X" or a dash while prices load. */
export function estimateLabel(estimate?: WizardCatalogue['estimate']): string {
  return estimate && estimate.cost > 0 ? ` · ≈ ${money(Math.round(estimate.cost))}` : '';
}
