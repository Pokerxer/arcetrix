import type { WizardErrors, WizardState } from '@/lib/wizardState';
import type { PlanningOffer } from '@/lib/occasionBudgetPlan';
import type { ListEntry } from '@/lib/occasionListCoverage';

/** The shell's ONE catalogue sample (types → review) and the running estimate
 * computed from it: display only — prices never enter the request. */
export type WizardCatalogue = {
  offers: PlanningOffer[];
  status: string;
  retry: () => void;
  /** Every offer the customer has seen (sample + brand searches). */
  known: Record<string, PlanningOffer>;
  remember: (offers: PlanningOffer[]) => void;
  estimate: { cost: number; savings: number; unpriced: string[] };
  loading: boolean;
};

/** Shared props every wizard step receives from the shell. */
export type StepProps = { state: WizardState; errors: WizardErrors; onPatch: (patch: Partial<WizardState>) => void; catalogue?: WizardCatalogue;
  /** Pasted rows under review (not yet on the list) → the sidebar's counts. */
  onDraftList?: (entries: ListEntry[]) => void };

export const WIZARD_STEPS: { id: WizardState['step']; title: string; short: string }[] = [
  { id: 'event', title: 'The event', short: 'Event' },
  { id: 'guests', title: 'Your guests', short: 'Guests' },
  { id: 'types', title: 'Drink types', short: 'Types' },
  { id: 'categories', title: 'Drink categories', short: 'Categories' },
  { id: 'build', title: 'Build your list', short: 'Your list' },
  { id: 'extras', title: 'Extras & notes', short: 'Extras' },
  { id: 'review', title: 'Review & send', short: 'Review' },
];
