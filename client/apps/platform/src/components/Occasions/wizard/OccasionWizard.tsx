'use client';
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import Link from 'next/link';
import { nigeriaDate, occasionLabel, type OccasionId } from '@/lib/occasionBrief';
import { occasionGuestProfile, wizardDeepLinkPatch } from '@/lib/occasionSubpagePlan';
import { clearWizardState, hasWizardProgress, initialWizardState, readWizardState, validateStep, wizardReducer, writeWizardState } from '@/lib/wizardState';
import { liveWizardState, livePlanLines, liveTypeLines, planningInputKey } from '@/lib/wizardLivePlan';
import { trackWizardComplete, trackWizardStep } from '@/lib/commercialEnquiry';
import { writeOccasionDraft } from '@/lib/occasionDraft';
import { wizardDraftPatch } from '@/lib/wizardBrief';
import PostSendChat from '../chat/PostSendChat';
import type { OccasionReceipt } from '@/lib/occasionRequest';
import { WIZARD_STEPS, type StepProps, type WizardCatalogue } from './wizardSteps';
import { budgetCap, type PlanningOffer } from '@/lib/occasionBudgetPlan';
import { chosenRows, planEstimate } from '@/lib/wizardProductPicks';
import { useCatalogueOffers } from './useCatalogueOffers';
import { usePackRates, withPackRates } from './usePackRates';
import EstimateSidebar from './EstimateSidebar';
import type { ListEntry } from '@/lib/occasionListCoverage';
import EventStep from './steps/EventStep';
import GuestsStep from './steps/GuestsStep';
import TypesStep from './steps/TypesStep';
import CategoriesStep from './steps/CategoriesStep';
import BuildListStep from './steps/BuildListStep';
import ExtrasStep from './steps/ExtrasStep';
import ReviewStep from './steps/ReviewStep';

const railButton = 'flex min-h-[40px] items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors';

function CurrentStep({ state, errors, onPatch, catalogue, onDraftList }: StepProps) {
  switch (state.step) {
    case 'event': return <EventStep state={state} errors={errors} onPatch={onPatch} />;
    case 'guests': return <GuestsStep state={state} errors={errors} onPatch={onPatch} />;
    case 'types': return <TypesStep state={state} errors={errors} onPatch={onPatch} catalogue={catalogue} />;
    case 'categories': return <CategoriesStep state={state} errors={errors} onPatch={onPatch} catalogue={catalogue} />;
    case 'build': return <BuildListStep state={state} errors={errors} onPatch={onPatch} catalogue={catalogue} onDraftList={onDraftList} />;
    case 'extras': return <ExtrasStep state={state} errors={errors} onPatch={onPatch} />;
    case 'review': return <p className="text-sm text-gray-500">Loading your review…</p>;
  }
}

/**
 * The ONE occasion calculator: /occasions, every occasion page and /events
 * render this component. `occasion` presets a fresh plan to that occasion;
 * `scope` gives the page its own session slot (see `wizardStorageKey`);
 * `title` replaces the generic planner heading (unique H2 per page).
 */
export default function OccasionWizard({ occasion, scope, title }: { occasion?: OccasionId; scope?: string; title?: string } = {}) {
  const [storedState, dispatch] = useReducer(wizardReducer, initialWizardState);
  const state = liveWizardState(storedState);
  const [today, setToday] = useState('');
  const [restored, setRestored] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [receipt, setReceipt] = useState<OccasionReceipt>();
  const [itemsError, setItemsError] = useState('');
  const startedRef = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const skipGuestProfileRef = useRef(false);
  // Mount-only: restore the session plan and honour the ?occasion= deep link.
  useEffect(() => {
    setToday(nigeriaDate());
    const saved = readWizardState(scope);
    if (!saved && occasion) dispatch({ type: 'patch', value: { occasion } });
    if (saved) {
      prevOccasionRef.current = saved.occasion;
      if (Number(saved.guests) > 0) skipGuestProfileRef.current = true;
      dispatch({ type: 'hydrate', value: saved.buildMode === 'own' && saved.items.length && saved.items.every(item => item.fromSuggestions || item.id.startsWith('funded-')) ? { ...saved, buildMode: 'suggestions' } : saved });
      setRestored(true);
    }
    // ?occasion= (and, from the occasion subpages, guests/hours/pace/types/
    // budget): the same inputs the subpage planned with, so the numbers match.
    const link = wizardDeepLinkPatch(window.location.search);
    if (link) {
      // A link with guests carries the occasion preset already.
      if (link.guests) { prevOccasionRef.current = link.occasion ?? ''; skipGuestProfileRef.current = true; }
      dispatch({ type: 'patch', value: link });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (today) writeWizardState(state, scope);
  }, [state, today, scope]);

  // Choosing an occasion shares the total guests across the profile: the
  // adults/children split, gender mix and drink preference default from the
  // occasion's preset (drinks.ng's guest-profile idea) — all still adjustable.
  const prevOccasionRef = useRef(initialWizardState.occasion);
  useEffect(() => {
    if (state.occasion === prevOccasionRef.current) return;
    prevOccasionRef.current = state.occasion;
    if (!state.occasion) return;
    const guests = Number(state.guests) || 0;
    const profile = occasionGuestProfile(state.occasion, guests);
    const children = guests > 0 ? profile.children : Number(state.children) || 0;
    dispatch({ type: 'patch', value: { children: String(children), menPct: profile.menPct, alcoholPct: profile.alcoholPct } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.occasion]);

  // The occasion is usually chosen (or preset by an occasion page) before the
  // guest count, when there is nothing to split yet. So while the children
  // still equal the occasion's share of the previous guest count (i.e. the
  // customer has not set them), they follow the guest count: weddings 60 →
  // 6 children, also when "60" is typed digit by digit. Restored plans and
  // deep links keep their own numbers (skipGuestProfileRef).
  const guestsSeenRef = useRef(0);
  useEffect(() => {
    const guests = Number(state.guests) || 0;
    const previous = guestsSeenRef.current;
    guestsSeenRef.current = guests;
    if (skipGuestProfileRef.current) { if (guests > 0) skipGuestProfileRef.current = false; return; }
    if (!state.occasion || guests === previous) return;
    const current = Number(state.children) || 0;
    const untouched = current === (previous > 0 ? occasionGuestProfile(state.occasion, previous).children : 0);
    if (!untouched) return;
    const children = guests > 0 ? occasionGuestProfile(state.occasion, guests).children : 0;
    if (children !== current) dispatch({ type: 'patch', value: { children: String(children) } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.guests]);

  const errors = useMemo(() => (today ? validateStep(state, today) : {}), [state, today]);

  const onPatch = (value: Partial<typeof state>) => {
    const patch = { ...value };
    if (value.suggested) patch.suggestionInputsKey = planningInputKey(state);
    if (value.productQuantities) patch.productInputsKey = planningInputKey(state);
    // Switching to manual editing takes a deliberate snapshot of the live list.
    if (value.buildMode === 'own' && !value.items) patch.items = state.items.map(item => ({ ...item, fromSuggestions: false }));
    dispatch({ type: 'patch', value: patch });
  };

  function next() {
    if (Object.keys(errors).length) return;
    if (!startedRef.current) { trackWizardStep(state.step, 'start'); startedRef.current = true; }
    trackWizardStep(state.step, 'complete');
    // The review step's form restores its fields from the occasion draft, so
    // the plan must be written before that form mounts.
    if (WIZARD_STEPS[stepIndex + 1]?.id === 'review') {
      writeOccasionDraft('general', wizardDraftPatch(state));
    }
    dispatch({ type: 'patch', value: { items: state.items, suggested: state.suggested, suggestionInputsKey: state.suggestionInputsKey } });
    dispatch({ type: 'next', today });
    setItemsError('');
    headingRef.current?.focus({ preventScroll: true });
  }

  // On the types step the plan is summarised per TYPE — categories are not
  // refined yet, so per-drink rows would misrepresent the decision point.
  const lines = state.step === 'types' ? liveTypeLines(state) : livePlanLines(state);

  const stepIndex = WIZARD_STEPS.findIndex(step => step.id === state.step);
  const current = WIZARD_STEPS[stepIndex];

  // ONE catalogue sample from the types step onward feeds the running
  // "≈ ₦X total · ₦Y per guest" everywhere (steps, sidebar, mobile bar).
  const sampling = stepIndex >= WIZARD_STEPS.findIndex(step => step.id === 'types');
  const offersState = useCatalogueOffers(state.categories, budgetCap(state.budgetAmount, state.budgetRange), sampling, state.priceTiers);
  const [knownRaw, setKnown] = useState<Record<string, PlanningOffer>>({});
  const [draftList, setDraftList] = useState<ListEntry[]>([]);
  const planLines = livePlanLines(state);
  // Pack rates live on the product page only: fetch them for the brands on
  // the list, then price every line with them (sample + remembered offers).
  const listed = useMemo(() => planLines.filter(line => line.bottles > 0)
    .flatMap(line => chosenRows(state, line, offersState.offers, knownRaw).map(row => row.offer)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(planLines), offersState.offers, knownRaw, state.productPicks, state.productQuantities, state.productInputsKey, state.sparklingService]);
  const packRates = usePackRates(listed);
  const sample = useMemo(() => withPackRates(offersState.offers, packRates), [offersState.offers, packRates]);
  const known = useMemo(() => Object.fromEntries(withPackRates(Object.values(knownRaw), packRates).map(offer => [offer.id, offer])), [knownRaw, packRates]);
  const estimate = useMemo(() => planEstimate(state, planLines, sample, known),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(planLines), sample, known, state.productPicks, state.productQuantities, state.productInputsKey, state.sparklingService]);
  const catalogue: WizardCatalogue = {
    ...offersState, offers: sample, known, estimate,
    remember: offers => setKnown(prev => ({ ...prev, ...Object.fromEntries(offers.map(offer => [offer.id, offer])) })),
    loading: offersState.status.startsWith('Checking'),
  };

  // Phones scroll the step rail sideways: keep the current step in view.
  const railRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const pill = railRef.current?.querySelector<HTMLElement>('[aria-current="step"]');
    const rail = railRef.current;
    if (pill && rail && rail.scrollWidth > rail.clientWidth) rail.scrollTo({ left: pill.offsetLeft - 16, behavior: 'smooth' });
  }, [state.step]);

  function onWizardReceipt(saved: OccasionReceipt) {
    trackWizardComplete(state.occasion);
    clearWizardState(scope);
    setRestored(false);
    setReceipt(saved);
  }

  return <section id="occasion-planner" aria-labelledby="wizard-heading" className="scroll-mt-28 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-[0_8px_40px_-20px_rgba(53,16,20,0.22)]">
    <header className="border-b border-gray-100 px-4 pb-4 pt-5 sm:px-6 sm:pb-5 sm:pt-6">
      <div className="flex flex-wrap items-center gap-3">
        <p className="rounded-lg bg-[#7c1d1d] px-3 py-1.5 text-[11px] font-bold uppercase tracking-wide text-white">Step {stepIndex + 1} / {WIZARD_STEPS.length}</p>
        <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-[#7c1d1d]">Plan it step by step</p>
      </div>
      <h2 id="wizard-heading" ref={headingRef} tabIndex={-1} className="mt-3 scroll-mt-32 text-xl font-bold sm:text-2xl tracking-tight text-gray-950 focus:outline-none">{title ?? 'Plan your drinks in seven short steps.'}</h2>
      <p className={`mt-2 text-sm leading-6 text-gray-600 ${stepIndex > 0 ? 'hidden sm:block' : ''}`}>Tell us about the event, we suggest the quantities, and our team confirms the bottles, prices, stock and delivery. You can customise everything later.</p>
      {restored && hasWizardProgress(occasion && state.occasion === occasion ? { ...state, occasion: '' } : state) && <p className="mt-3 flex flex-wrap items-center gap-3 rounded-xl bg-[#fff8ec] px-4 py-2.5 text-xs text-gray-700">
        <span className="text-xs leading-5">We restored the plan you started in this session — step {stepIndex + 1} of {WIZARD_STEPS.length} ({current.short.toLowerCase()}).</span>
        <button type="button" onClick={() => { clearWizardState(scope); dispatch({ type: 'reset' }); prevOccasionRef.current = ''; if (occasion) dispatch({ type: 'patch', value: { occasion } }); setRestored(false); }} className="min-h-[32px] font-semibold text-[#7c1d1d] underline">Start over</button>
      </p>}
    </header>
    <nav ref={railRef} aria-label="Planner steps" className="flex snap-x gap-2 overflow-x-auto border-b border-gray-100 px-4 py-3 [scrollbar-width:none] sm:flex-wrap sm:overflow-visible sm:px-6 sm:py-4 [&::-webkit-scrollbar]:hidden">
      {WIZARD_STEPS.map((step, index) => (
        <button key={step.id} type="button" disabled={index > stepIndex} onClick={() => dispatch({ type: 'goTo', step: step.id })}
          aria-current={step.id === state.step ? 'step' : undefined}
          className={`${railButton} shrink-0 snap-start ${index === stepIndex ? 'border-[#7c1d1d] bg-[#7c1d1d] text-white' : index < stepIndex ? 'border-[#7c1d1d]/40 bg-white text-[#7c1d1d] hover:bg-[#fff8ec]' : 'border-gray-200 bg-gray-50 text-gray-400'}`}>
          <span aria-hidden="true">{index < stepIndex ? '✓' : index + 1}</span>{step.short}
        </button>
      ))}
    </nav>
    <div className={`grid items-start gap-5 px-4 py-5 sm:gap-6 sm:px-6 sm:py-6 ${state.step === 'event' || state.step === 'guests' ? '' : 'lg:grid-cols-[1fr_300px]'}`}>
      <div className="min-w-0">
        {state.step === 'review'
          ? <ReviewStep state={state} errors={errors} onPatch={onPatch} catalogue={catalogue} onReceipt={onWizardReceipt} headingRef={headingRef} onGoTo={step => dispatch({ type: 'goTo', step })} />
          : <>
            <h3 className="text-lg font-bold text-gray-950">{state.occasion === 'gifting' && current.id === 'guests' ? (state.guests === '1' ? 'Your gift' : 'Your recipients') : current.title}</h3>
            <div className="mt-4"><CurrentStep state={state} errors={errors} onPatch={onPatch} catalogue={catalogue} onDraftList={setDraftList} /></div>
            {itemsError && <p role="alert" className="mt-3 text-xs text-red-700">{itemsError}</p>}
            <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-gray-100 pt-5 max-sm:[&>button:nth-child(2)]:flex-1">
              <button type="button" onClick={() => dispatch({ type: 'back' })} disabled={state.step === 'event'}
                className="min-h-[44px] rounded-full border border-gray-200 px-5 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40">Back</button>
              <button type="button" onClick={next} disabled={!today}
                className="min-h-[44px] rounded-full bg-[#7c1d1d] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#571419] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7c1d1d] disabled:opacity-50">
                {state.step === 'extras' ? 'Review my plan' : 'Continue'}
              </button>
              {Object.keys(errors).length > 0 && <p role="alert" className="text-xs text-red-700">Check the highlighted fields before continuing.</p>}
            </div>
          </>}
      </div>
      <div className="order-first lg:order-none">
        {state.step !== 'event' && state.step !== 'guests' && <EstimateSidebar lines={lines} items={state.items} draftList={draftList} budget={budgetCap(state.budgetAmount, state.budgetRange)} state={state} estimate={state.buildMode === 'suggestions' ? catalogue.estimate : undefined} pricing={catalogue.loading} sheetOpen={sheetOpen} onSheetToggle={() => setSheetOpen(open => !open)} onAutomatic={() => onPatch({ buildMode: 'suggestions' })} emptyHint={state.step === 'types' ? 'No types chosen yet — pick a type to see the recommended quantities.' : undefined} />}
      </div>
    </div>
    <noscript><p className="px-6 pb-6 text-sm leading-6">The step-by-step planner needs JavaScript. You can still read every occasion guide or <a className="underline" href="/contact">contact our team</a> with your list.</p></noscript>
    <footer className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-gray-100 bg-gray-50/60 px-4 py-4 sm:px-6 text-xs text-gray-500">
      <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#163a30]" aria-hidden="true" />Same-day delivery for eligible Abuja orders</span>
      <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#163a30]" aria-hidden="true" />Authentic bottles, checked seller by seller</span>
      <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#163a30]" aria-hidden="true" />A human planner replies in about 30 minutes</span>
      <Link href="/authenticity-guarantee" className="font-semibold text-[#7c1d1d] underline underline-offset-4">Our authenticity guarantee</Link>
      <Link href="/shipping-info" className="font-semibold text-[#7c1d1d] underline underline-offset-4">Delivery details</Link>
    </footer>
    {receipt && <div className="border-t border-gray-100 bg-[#fff8ec] px-6 py-3 text-xs leading-6 text-gray-700"><p className="font-bold text-gray-950">Planning more?</p>Common additions our planners arrange: a welcome-cocktail station, extra ice supply, a VIP champagne table, after-party top-ups. Just ask in the chat below.</div>}
    {receipt && <div className="border-t border-gray-100 px-6 py-4"><PostSendChat key={receipt.conversationId} reference={receipt.reference} conversationId={receipt.conversationId} /></div>}
  </section>;
}
