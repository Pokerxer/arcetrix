'use client';
import Link from 'next/link';
import OccasionSelect from '@/components/Occasions/wizard/OccasionSelect';
import { Stepper } from '@/components/Occasions/wizard/steps/GuestsStep';
import type { EventStageProps } from '../stageProps';

const fieldClass = 'mt-2 w-full min-h-11 rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-base sm:text-sm text-gray-900 focus:border-[#163a30] focus:outline-none focus:ring-2 focus:ring-[#163a30]/15';

export default function EventInfoStage({ state, onPatch, today }: EventStageProps) {
  return <div className="space-y-5">
    <div>
      <span className="text-sm font-semibold text-gray-800" id="event-type-label">Event type *</span>
      <div className="mt-2"><OccasionSelect id="event-type" value={state.eventType} onChange={id => onPatch({ eventType: id })} /></div>
    </div>
    <div>
      <span className="text-sm font-semibold text-gray-800">Number of guests *</span>
      <div className="mt-2 max-w-xs"><Stepper id="event-info-guests" value={state.guests} suffix="guests" increaseLabel="guests"
        onValue={value => { const guests = Math.min(9999, Number(value) || 0); onPatch({ guests: String(guests), children: String(Math.min(Number(state.children) || 0, guests)) }); }} /></div>
      <span className="mt-1.5 block text-xs font-normal text-gray-500">The guest profile, quantities and prices all size from this.</span>
    </div>
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="block text-sm font-semibold text-gray-800" htmlFor="event-city">Delivery city *
        <input id="event-city" autoComplete="address-level2" maxLength={80} required className={fieldClass} value={state.city} onChange={event => onPatch({ city: event.target.value })} placeholder="e.g. Abuja" />
      </label>
      <label className="block text-sm font-semibold text-gray-800" htmlFor="event-date">Event date *
        <input id="event-date" type="date" min={today || undefined} required className={`${fieldClass} min-w-0`} value={state.date} onChange={event => onPatch({ date: event.target.value })} />
      </label>
    </div>
    <label className="block text-sm font-semibold text-gray-800" htmlFor="event-venue">Venue
      <input id="event-venue" maxLength={120} className={fieldClass} value={state.venue} onChange={event => onPatch({ venue: event.target.value })} placeholder="e.g. International Conference Centre" />
    </label>
    <label className="block text-sm font-semibold text-gray-800" htmlFor="event-budget">Drinks budget (₦)
      <input id="event-budget" inputMode="numeric" className={fieldClass} value={state.budget} onChange={event => onPatch({ budget: event.target.value.replace(/[^\d]/g, '') })} placeholder="e.g. 2000000" />
      <span className="mt-1.5 block text-xs font-normal text-gray-500">The planner tracks your spend against this as you build the plan.</span>
    </label>
    <p className="rounded-xl bg-[#fff8ec] px-4 py-3 text-xs leading-6 text-gray-600">Need venue-sized quantities without live prices? The <Link href="/occasions" className="font-semibold text-[#7c1d1d] underline">occasions planner</Link> sends an enquiry to the team instead.</p>
  </div>;
}
