'use client';
import { budgetTracker, linesSubtotal, type EventLine } from '@/lib/eventOffers';
import { occasionLabel } from '@/lib/occasionBrief';
import { WIZARD_EXTRAS_LABELS } from '@/lib/wizardBrief';
import type { WizardExtras } from '@/lib/wizardState';
import { FINE_CATEGORY_LABELS, type FineCategoryId } from '@/lib/occasionCategories';
import type { EventStageProps } from '../stageProps';

type Props = EventStageProps & { lines: EventLine[]; subtotal: number; budget: ReturnType<typeof budgetTracker> };

export default function EventReviewStage({ state, lines, subtotal, budget }: Props) {
  const alcoholic = lines.filter(line => {
    const group = FINE_CATEGORY_LABELS[line.key as FineCategoryId] ? undefined : undefined;
    return group === undefined && !isAlcoholFree(line.key);
  }).reduce((sum, line) => sum + line.quantity, 0);
  const alcoholFree = lines.reduce((sum, line) => sum + line.quantity, 0) - alcoholic;
  const services = (Object.keys(WIZARD_EXTRAS_LABELS) as (keyof WizardExtras)[]).filter(key => state.services[key]).map(key => WIZARD_EXTRAS_LABELS[key]);
  return <div className="space-y-4">
    <div className="rounded-2xl border border-gray-200 bg-gray-50/60 p-4">
      <p className="text-sm font-bold text-gray-950">Event summary</p>
      <p className="mt-2 text-sm leading-6 text-gray-700">
        {state.eventType && occasionLabel(state.eventType)} · {state.city || 'City not set'}{state.venue.trim() ? ` · ${state.venue.trim()}` : ''}{state.date ? ` · ${state.date}` : ''}
      </p>
      {state.guests && <p className="mt-1 text-xs leading-5 text-gray-500">{Number(state.guests).toLocaleString('en-NG')} guests{Number(state.children) > 0 ? ` (${(Number(state.guests) - Number(state.children)).toLocaleString('en-NG')} adults, ${Number(state.children).toLocaleString('en-NG')} children)` : ''} · {state.hours} hours · {state.pace} pace</p>}
      {state.categories.length > 0 && <p className="mt-1 text-xs leading-5 text-gray-500">{state.categories.map(id => FINE_CATEGORY_LABELS[id as FineCategoryId] ?? id).join(' · ')}</p>}
    </div>
    <div className="rounded-2xl border border-gray-200 bg-gray-50/60 p-4">
      <p className="text-sm font-bold text-gray-950">Drinks & cost</p>
      <p className="mt-2 text-sm leading-6 text-gray-700">{lines.length} lines · beverage subtotal <strong>₦{subtotal.toLocaleString('en-NG')}</strong></p>
      {subtotal > 0 && (() => {
        const pct = Math.round((alcoholic / (alcoholic + alcoholFree || 1)) * 100);
        return <div className="mt-2">
          <div className="flex h-2 overflow-hidden rounded-full bg-gray-100" role="img" aria-label={`About ${pct}% of the plan is alcoholic bottles`}>
            <span className="bg-[#163a30]" style={{ width: `${pct}%` }} />
            <span className="bg-[#d5b26b]" style={{ width: `${100 - pct}%` }} />
          </div>
          <p className="mt-1.5 flex items-center justify-between text-[11px] text-gray-500"><span>Alcoholic {alcoholic.toLocaleString('en-NG')}</span><span>Non-alcoholic {alcoholFree.toLocaleString('en-NG')}</span></p>
        </div>;
      })()}
      {budget.budget !== null && <p className={`mt-2 text-xs font-semibold ${budget.status === 'over' ? 'text-red-700' : 'text-[#163a30]'}`}>{budget.status === 'over' ? `₦${Math.abs(budget.remaining ?? 0).toLocaleString('en-NG')} over budget` : `₦${(budget.remaining ?? 0).toLocaleString('en-NG')} left of ₦${budget.budget.toLocaleString('en-NG')}`}</p>}
    </div>
    {services.length > 0 && <div className="rounded-2xl border border-gray-200 bg-gray-50/60 p-4">
      <p className="text-sm font-bold text-gray-950">Event services</p>
      <p className="mt-2 text-xs leading-6 text-gray-600">{services.join(' · ')} — quoted by the team.</p>
    </div>}
  </div>;
}

function isAlcoholFree(key: string): boolean {
  return ['soft-drinks', 'water', 'juice', 'malt-drinks', 'energy-drinks', 'mixers', 'syrups'].includes(key);
}
