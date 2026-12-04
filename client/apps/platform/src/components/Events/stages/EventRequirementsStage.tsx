'use client';
import { FINE_CATEGORIES, FINE_CATEGORY_LABELS, type FineCategoryId } from '@/lib/occasionCategories';
import { CATEGORY_ICONS } from '@/components/Occasions/wizard/categoryIcons';
import type { EventStageProps } from '../stageProps';

export default function EventRequirementsStage({ state, onPatch }: EventStageProps) {
  function toggle(id: FineCategoryId) {
    const next = state.categories.includes(id) ? state.categories.filter(value => value !== id) : [...state.categories, id];
    onPatch({ categories: next });
  }
  return <div>
    <fieldset aria-label="Drink categories">
      <legend className="text-sm font-bold text-gray-950">Which drinks will you order?</legend>
      <p className="mt-1 text-xs leading-5 text-gray-500">Select the drinks you&apos;d like to include — each card shows what it is worth for {Number(state.guests).toLocaleString('en-NG')} guests, and the priced plan populates as you pick.</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {FINE_CATEGORIES.map(category => {
          const Icon = CATEGORY_ICONS[category.id];
          const selected = state.categories.includes(category.id);
          return <button key={category.id} type="button" aria-pressed={selected} onClick={() => toggle(category.id)}
            className={`flex min-h-14 items-center gap-3 rounded-xl border px-4 py-3 text-left ${selected ? 'border-[#163a30] bg-[#fff8ec]' : 'border-gray-200 bg-white hover:border-[#163a30]/40'}`}>
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${selected ? 'bg-[#163a30]/10 text-[#163a30]' : 'bg-gray-100 text-gray-500'}`}><Icon className="h-5 w-5" aria-hidden="true" /></span>
            <span className="min-w-0 flex-1">
              <span className={`block truncate text-sm font-bold ${selected ? 'text-[#163a30]' : 'text-gray-950'}`}>{FINE_CATEGORY_LABELS[category.id]}</span>
              <span className="block text-xs text-gray-500">Live offers on the product step</span>
            </span>
            <span aria-hidden="true" className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border text-xs font-bold ${selected ? 'border-[#163a30] bg-[#163a30] text-white' : 'border-gray-300 bg-white text-transparent'}`}>✓</span>
          </button>;
        })}
      </div>
    </fieldset>
    <p className="mt-4 rounded-xl border border-[#dfcfb8] bg-[#fff8ec] px-4 py-3 text-xs leading-6 text-gray-700">Categories without live offers become sourcing requests for our team instead of bottles you can add to the cart.</p>
  </div>;
}
