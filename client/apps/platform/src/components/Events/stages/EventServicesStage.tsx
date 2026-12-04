'use client';
import { WIZARD_EXTRAS_LABELS } from '@/lib/wizardBrief';
import type { WizardExtras } from '@/lib/wizardState';
import type { EventStageProps } from '../stageProps';

export default function EventServicesStage({ state, onPatch }: EventStageProps) {
  function toggle(key: keyof WizardExtras) {
    onPatch({ services: { ...state.services, [key]: !state.services[key] } });
  }
  return <div>
    <fieldset aria-label="Event services">
      <legend className="text-sm font-bold text-gray-950">Anything to add on the day?</legend>
      <p className="mt-1 text-xs leading-5 text-gray-500">Select the services you need — they travel with your plan for the team to quote.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {(Object.keys(WIZARD_EXTRAS_LABELS) as (keyof WizardExtras)[]).map(key => (
          <button key={key} type="button" aria-pressed={state.services[key]} onClick={() => toggle(key)}
            className={`min-h-11 rounded-full border px-5 py-2.5 text-sm font-semibold ${state.services[key] ? 'border-[#163a30] bg-[#fff8ec] text-[#163a30]' : 'border-gray-200 bg-white text-gray-700 hover:border-[#163a30]/40'}`}>{WIZARD_EXTRAS_LABELS[key]}</button>
        ))}
      </div>
      <p className="mt-2 text-xs text-gray-500">Services are arranged and priced by our team — they are not added to the bottle subtotal here.</p>
    </fieldset>
  </div>;
}
