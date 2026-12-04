'use client';
import type { IconType } from 'react-icons';
import Link from 'next/link';
import { PiCheckBold, PiCookieBold, PiGiftBold, PiSnowflakeBold, PiSparkleBold, PiTruckBold, PiUsersThreeBold, PiWineBold, PiFlaskBold, PiMartiniBold, PiThermometerColdBold } from 'react-icons/pi';
import { money } from '@/components/Merchandising/offers';
import { WIZARD_EXTRAS_LABELS } from '@/lib/wizardBrief';
import { livePlanLines } from '@/lib/wizardLivePlan';
import { cocktailGuestsFor, EXTRAS_PER_GUEST, extrasCost, staffNeed, suggestedExtras, withSuggestedExtras, WIZARD_EXTRAS_DETAILS, WIZARD_EXTRAS_SHOP } from '@/lib/wizardExtras';
import type { ExtraShopKey, WizardExtras } from '@/lib/wizardState';
import ExtraShopPicker from './ExtraShopPicker';
import QuantityInput from './QuantityInput';
import type { StepProps } from '../wizardSteps';

const fieldClass = 'mt-2 w-full min-h-[44px] rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-[16px] sm:text-sm text-gray-900 focus:border-[#7c1d1d] focus:outline-none focus:ring-2 focus:ring-[#7c1d1d]/15';
export const EXTRA_ICONS: Record<keyof WizardExtras, IconType> = {
  ice: PiSnowflakeBold, glassware: PiWineBold, packaging: PiGiftBold, staff: PiUsersThreeBold,
  cooling: PiThermometerColdBold, cocktails: PiMartiniBold, decanters: PiFlaskBold, snacks: PiCookieBold, delivery: PiTruckBold,
};

function Counter({ value, max, id }: { value: string; max: number; id: string }) {
  return <span id={id} className={`text-[11px] font-normal tabular-nums ${value.length > max * 0.9 ? 'text-[#7c1d1d]' : 'text-gray-400'}`}>{value.length}/{max}</span>;
}

/** Step 6 (redesigned 2 Dec 2026): add-on cards with what each one covers,
 * plan-based suggestions with the reason (ice by guests, glasses for poured
 * drinks, servers from 80 guests, packaging for gifting), notes
 * with a live counter. Only the toggles and text travel;
 * nothing here is priced. */
export default function ExtrasStep({ state, errors, onPatch }: StepProps) {
  // A per-guest bar makes no sense for gifting.
  const keys = (Object.keys(WIZARD_EXTRAS_LABELS) as (keyof WizardExtras)[]).filter(key => !(state.occasion === 'gifting' && EXTRAS_PER_GUEST[key]));
  const planLines = livePlanLines(state);
  const suggestions = suggestedExtras(state, planLines);
  // What each priced add-on would cost for this plan, shown on its card whether or not it is ticked.
  const priced = Object.fromEntries(extrasCost({ ...state, extras: { ...state.extras, ice: true, staff: true, cocktails: true, cooling: true } }, planLines).lines.map(line => [line.key, line]));
  const reasonFor = Object.fromEntries(suggestions.map(entry => [entry.key, entry.reason])) as Partial<Record<keyof WizardExtras, string>>;
  const pendingSuggestions = suggestions.filter(entry => !state.extras[entry.key]);
  const chosen = keys.filter(key => state.extras[key]);
  // Suggested add-ons lead, then the rest in their usual order.
  const ordered = [...keys.filter(key => reasonFor[key]), ...keys.filter(key => !reasonFor[key])];
  function toggle(key: keyof WizardExtras) {
    onPatch({ extras: { ...state.extras, [key]: !state.extras[key] } });
  }
  return <div className="space-y-6">
    <fieldset aria-describedby="wizard-extras-help">
      <legend className="text-sm font-bold text-gray-950">Anything to add on the day?</legend>
      <p id="wizard-extras-help" className="mt-1 text-xs leading-5 text-gray-500">Tap what you&apos;d like our team to arrange or quote. Cocktails, ice and servers show an estimated price for your plan (added to your estimate); everything else is quoted by our team.</p>
      {pendingSuggestions.length > 0 && <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#dfcfb8] bg-[#fff8ec] px-4 py-3">
        <p className="flex min-w-0 items-center gap-2 text-sm font-semibold text-gray-900"><PiSparkleBold className="h-4 w-4 shrink-0 text-[#7c1d1d]" aria-hidden="true" /><span className="text-sm">{pendingSuggestions.length === 1 ? '1 add-on suits your plan' : `${pendingSuggestions.length} add-ons suit your plan`}</span></p>
        <button type="button" onClick={() => onPatch({ extras: withSuggestedExtras(state.extras, suggestions) })}
          className="min-h-[44px] shrink-0 rounded-full bg-[#7c1d1d] px-4 text-sm font-semibold text-white hover:bg-[#571419]">Add suggested</button>
      </div>}
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {ordered.map(key => {
          const Icon = EXTRA_ICONS[key];
          const on = state.extras[key];
          const reason = reasonFor[key];
          const shop = WIZARD_EXTRAS_SHOP[key];
          return <div key={key} className={`rounded-xl border transition-colors ${on ? 'border-[#7c1d1d] bg-[#fff8ec]' : 'border-gray-200 bg-white hover:border-[#7c1d1d]/40'}`}>
          <button type="button" aria-pressed={on} onClick={() => toggle(key)}
            className="flex min-h-[72px] w-full items-start gap-3 rounded-xl px-4 py-3 text-left">
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${on ? 'bg-[#7c1d1d]/10 text-[#7c1d1d]' : 'bg-gray-100 text-gray-500'}`}><Icon className="h-5 w-5" aria-hidden="true" /></span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-1.5">
                <span className={`text-sm font-bold ${on ? 'text-[#7c1d1d]' : 'text-gray-950'}`}>{WIZARD_EXTRAS_LABELS[key]}</span>
                {reason && <span className="rounded bg-[#163a30]/10 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#163a30]">Suggested</span>}
              </span>
              <span className="mt-0.5 block text-xs leading-5 text-gray-600">{WIZARD_EXTRAS_DETAILS[key]}</span>
              {EXTRAS_PER_GUEST[key] && !priced[key] && <span className="mt-1 block text-xs font-semibold leading-5 text-gray-900">{money(EXTRAS_PER_GUEST[key]!)} per guest</span>}
              {priced[key] && <span className="mt-1 block text-xs font-semibold leading-5 text-gray-900">≈ {money(priced[key].total)} · {priced[key].detail}</span>}
              {reason && <span className="mt-1 block text-xs leading-5 text-[#163a30]">{reason}</span>}
            </span>
            <span aria-hidden="true" className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${on ? 'border-[#7c1d1d] bg-[#7c1d1d] text-white' : 'border-gray-300 bg-white text-transparent'}`}><PiCheckBold className="h-3.5 w-3.5" /></span>
          </button>
          {key === 'cocktails' && on && (() => {
            const all = /^\d+$/.test(state.guests) ? Number(state.guests) : 0;
            if (!all) return null;
            const served = cocktailGuestsFor(state);
            const set = (value: number) => onPatch({ cocktailGuests: value === all ? undefined : Math.min(100000, Math.max(1, Math.round(value))) });
            return <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#7c1d1d]/10 px-4 py-2">
              <span className="text-xs text-gray-600">{state.cocktailGuests ? `Guests served (of ${all.toLocaleString('en-NG')})` : 'Every guest'}{state.cocktailGuests && <button type="button" onClick={() => onPatch({ cocktailGuests: undefined })} className="ml-2 min-h-[44px] text-xs font-semibold text-[#7c1d1d] underline">All guests</button>}</span>
              <span className="flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-1.5 py-1" aria-label="Guests served cocktails and mocktails">
                <button type="button" aria-label="Fewer cocktail guests" disabled={served <= 1} onClick={() => set(served - 1)} className="flex h-[44px] w-[44px] items-center justify-center rounded-lg border border-gray-200 text-sm font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-40">−</button>
                <QuantityInput value={served} max={100000} label="Guests served cocktails and mocktails" onCommit={value => set(value || 1)} className="w-16" />
                <button type="button" aria-label="More cocktail guests" onClick={() => set(served + 1)} className="flex h-[44px] w-[44px] items-center justify-center rounded-lg bg-[#7c1d1d] text-sm font-bold text-white hover:bg-[#571419]">+</button>
              </span>
            </div>;
          })()}
          {key === 'staff' && on && (() => {
            const staff = staffNeed(/^\d+$/.test(state.guests) ? Number(state.guests) : 0, Number(state.hours) || 0, state.servers);
            if (!staff.recommended) return null;
            const set = (value: number) => onPatch({ servers: value === staff.recommended ? undefined : Math.min(500, Math.max(1, value)) });
            return <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#7c1d1d]/10 px-4 py-2">
              <span className="text-xs text-gray-600">{state.servers ? `Recommended ${staff.recommended}` : `Recommended for ${Number(state.guests).toLocaleString('en-NG')} guests`}{state.servers && <button type="button" onClick={() => onPatch({ servers: undefined })} className="ml-2 min-h-[44px] text-xs font-semibold text-[#7c1d1d] underline">Reset</button>}</span>
              <span className="flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-1.5 py-1" aria-label="Number of servers">
                <button type="button" aria-label="Fewer servers" disabled={staff.servers <= 1} onClick={() => set(staff.servers - 1)} className="flex h-[44px] w-[44px] items-center justify-center rounded-lg border border-gray-200 text-sm font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-40">−</button>
                <span className="min-w-[4.5rem] text-center text-sm font-bold tabular-nums text-gray-950" aria-live="polite">{staff.servers} server{staff.servers === 1 ? '' : 's'}</span>
                <button type="button" aria-label="More servers" disabled={staff.servers >= 500} onClick={() => set(staff.servers + 1)} className="flex h-[44px] w-[44px] items-center justify-center rounded-lg bg-[#7c1d1d] text-sm font-bold text-white hover:bg-[#571419] disabled:opacity-40">+</button>
              </span>
            </div>;
          })()}
          {shop && on && <ExtraShopPicker category={decodeURIComponent(shop.split('category=')[1] ?? '')} label={WIZARD_EXTRAS_LABELS[key]}
            chosen={state.extraProducts?.[key as ExtraShopKey] ?? []}
            onChange={next => onPatch({ extraProducts: { ...state.extraProducts, [key]: next } })} />}
          {shop && !on && <Link href={shop} target="_blank" rel="noopener" className="ml-[4.25rem] mb-2 inline-flex min-h-[44px] items-center text-xs font-semibold text-[#7c1d1d] underline">See {WIZARD_EXTRAS_LABELS[key].toLowerCase()} in the shop</Link>}
          </div>;
        })}
      </div>
      <p role="status" className="mt-2 text-xs text-gray-600">{chosen.length ? `Our team will discuss: ${chosen.map(key => WIZARD_EXTRAS_LABELS[key]).join(', ')}.` : 'No add-ons chosen — that’s fine, drinks only.'}</p>
    </fieldset>


    <label className="block text-sm font-semibold text-gray-800" htmlFor="wizard-notes">
      <span className="flex items-center justify-between gap-2"><span className="text-sm">Anything else we should know?</span><Counter id="wizard-notes-count" value={state.notes} max={500} /></span>
      <textarea id="wizard-notes" rows={4} maxLength={500} className={`${fieldClass} resize-y`} value={state.notes} onChange={event => onPatch({ notes: event.target.value })}
        placeholder="Serving times, dress code for staff, delivery access, guests with allergies…"
        aria-invalid={errors.notes ? true : undefined} aria-describedby={errors.notes ? 'wizard-notes-error wizard-notes-count' : 'wizard-notes-count'} />
      {errors.notes && <p id="wizard-notes-error" className="mt-1.5 text-xs text-red-700">{errors.notes}</p>}
    </label>
  </div>;
}
