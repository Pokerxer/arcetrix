'use client';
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
    <div>
      <span className="text-sm font-semibold text-gray-800">Number of guests *</span>
      <div className="mt-2 max-w-xs"><Stepper id="wizard-event-guests" value={state.guests} suffix="guests" increaseLabel="guests"
        onValue={value => { const guests = Math.min(999, Number(value) || 0); onPatch({ guests: String(guests), children: String(Math.min(Number(state.children) || 0, guests)) }); }} /></div>
      <span className="mt-1.5 block text-xs font-normal text-gray-500">The guest profile, quantities and your estimate all size from this.</span>
      {errors.guests && <p id="wizard-event-guests-error" role="alert" className="mt-1.5 text-xs text-red-700">{errors.guests}</p>}
    </div>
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
