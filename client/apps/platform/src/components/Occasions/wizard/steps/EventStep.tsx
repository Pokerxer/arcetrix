'use client';
import { giftModeOf, newGiftGroup } from '@/lib/giftingPlan';
import { occasionLabel } from '@/lib/occasionBrief';
import { BUDGET_RANGES } from '@/lib/wizardState';
import OccasionSelect from '../OccasionSelect';
import { Stepper } from './GuestsStep';
import type { WizardState } from '@/lib/wizardState';
import type { StepProps } from '../wizardSteps';

const fieldClass = 'mt-2 w-full min-h-[44px] rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-[16px] sm:text-sm text-gray-900 focus:border-[#7c1d1d] focus:outline-none focus:ring-2 focus:ring-[#7c1d1d]/15';

export default function EventStep({ state, errors, onPatch }: StepProps) {
  return <div className="space-y-5">
    <div>
      <span className="text-sm font-semibold text-gray-800" id="wizard-occasion-label">What are you planning? *</span>
      <div className="mt-2"><OccasionSelect id="wizard-occasion" value={state.occasion} invalid={Boolean(errors.occasion)}
        onChange={id => onPatch({ occasion: id as WizardState['occasion'] })} /></div>
      {errors.occasion && <p id="wizard-occasion-error" role="alert" className="mt-2 text-xs text-red-700">{errors.occasion}</p>}
    </div>
    {state.occasion === 'gifting' ? <GiftAudience state={state} error={errors.guests} onPatch={onPatch} /> : <div>
      <span className="text-sm font-semibold text-gray-800">Number of guests *</span>
      <div className="mt-2 max-w-xs"><Stepper id="wizard-event-guests" value={state.guests} suffix="guests" increaseLabel="guests"
        onValue={value => { const guests = Math.min(999, Number(value) || 0); onPatch({ guests: String(guests), children: String(Math.min(Number(state.children) || 0, guests)) }); }} /></div>
      <span className="mt-1.5 block text-xs font-normal text-gray-500">The guest profile, quantities and your estimate all size from this.</span>
      {errors.guests && <p id="wizard-event-guests-error" role="alert" className="mt-1.5 text-xs text-red-700">{errors.guests}</p>}
    </div>}
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="block text-sm font-semibold text-gray-800" htmlFor="wizard-city">Delivery city *
        <input id="wizard-city" autoComplete="address-level2" maxLength={80} required className={fieldClass} value={state.city}
          onChange={event => onPatch({ city: event.target.value })} placeholder="e.g. Abuja"
          aria-invalid={errors.city ? true : undefined} aria-describedby={errors.city ? 'wizard-city-error' : undefined} />
        {errors.city && <p id="wizard-city-error" className="mt-1.5 text-xs text-red-700">{errors.city}</p>}
      </label>
      <label className="block text-sm font-semibold text-gray-800" htmlFor="wizard-date">Preferred date
        <input id="wizard-date" type="date" className={`${fieldClass} min-w-0`} value={state.date} onChange={event => onPatch({ date: event.target.value })}
          aria-invalid={errors.date ? true : undefined} aria-describedby={errors.date ? 'wizard-date-error' : undefined} />
        {errors.date && <p id="wizard-date-error" className="mt-1.5 text-xs text-red-700">{errors.date}</p>}
      </label>
    </div>
    <label className="block text-sm font-semibold text-gray-800" htmlFor="wizard-venue">Venue
      <input id="wizard-venue" maxLength={120} className={fieldClass} value={state.venue} onChange={event => onPatch({ venue: event.target.value })} placeholder="e.g. International Conference Centre, Abuja" />
      <span className="mt-1.5 block text-xs font-normal text-gray-500">Optional — helps the team plan delivery and setup.</span>
    </label>
    <label className="block text-sm font-semibold text-gray-800" htmlFor="wizard-budget-range">Budget range
      <select id="wizard-budget-range" className={`${fieldClass} pr-10`} value={state.budgetRange} onChange={event => onPatch({ budgetRange: event.target.value })}>
        <option value="">Choose a range (optional)</option>
        {BUDGET_RANGES.map(range => <option key={range} value={range}>{range}</option>)}
      </select>
      <span className="mt-1.5 block text-xs font-normal text-gray-500">A rough band is enough — the team confirms exact prices from current stock.</span>
    </label>
    <p className="rounded-xl bg-[#fff8ec] px-4 py-3 text-xs leading-6 text-gray-600">You can customise everything later — the team reviews every detail with you before anything is ordered.</p>
  </div>;
}

/**
 * Gifting: "Who is the gift for?" — one person (recipients fixed at 1, simple
 * gift card on the next step) or a group with a count (recipient groups on
 * the next step). Keeps `guests` = recipient total; a single existing group
 * follows the count.
 */
function GiftAudience({ state, error, onPatch }: { state: WizardState; error?: string; onPatch: (value: Partial<WizardState>) => void }) {
  const mode = giftModeOf(state.giftMode, state.guests);
  const groups = state.giftGroups ?? [];
  const chooseOne = () => onPatch({ giftMode: 'one', guests: '1', giftGroups: [{ ...(groups[0] ?? newGiftGroup('g1')), recipients: 1 }] });
  const chooseGroup = () => onPatch({ giftMode: 'group', guests: state.guests === '1' ? '' : state.guests, giftGroups: groups.length === 1 && groups[0].recipients === 1 ? [{ ...groups[0], recipients: 0 }] : groups });
  const pill = (active: boolean) => `min-h-11 rounded-full border px-4 text-sm font-semibold transition ${active ? 'border-[#7c1d1d] bg-[#fff8ec] text-[#7c1d1d]' : 'border-gray-300 bg-white text-gray-700 hover:border-gray-400'}`;
  return <div>
    <span className="text-sm font-semibold text-gray-800" id="wizard-gift-audience">Who is the gift for? *</span>
    <div role="radiogroup" aria-labelledby="wizard-gift-audience" className="mt-2 flex flex-wrap gap-2">
      <button type="button" role="radio" aria-checked={mode === 'one' && state.guests === '1'} className={pill(mode === 'one' && state.guests === '1')} onClick={chooseOne}>Just one person</button>
      <button type="button" role="radio" aria-checked={mode === 'group'} className={pill(mode === 'group')} onClick={chooseGroup}>A group of people</button>
    </div>
    {mode === 'group' && <div className="mt-3 max-w-xs"><Stepper id="wizard-event-guests" value={state.guests} suffix="people" increaseLabel="recipients"
      onValue={value => { const guests = Math.min(999, Number(value) || 0); onPatch({ guests: String(guests), ...(groups.length === 1 ? { giftGroups: [{ ...groups[0], recipients: guests }] } : {}) }); }} /></div>}
    <span className="mt-1.5 block text-xs font-normal text-gray-500">{mode === 'one' && state.guests === '1' ? 'One gift: you will choose the format and budget next.' : 'You can split them into groups — clients, staff — on the next step.'}</span>
    {error && <p id="wizard-event-guests-error" role="alert" className="mt-1.5 text-xs text-red-700">{error}</p>}
  </div>;
}
