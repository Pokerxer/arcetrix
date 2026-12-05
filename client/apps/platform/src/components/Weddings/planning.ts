// Deterministic planning config for the wedding page. Quantities only — no
// prices, sizes or pack choices appear in planning output; pricing stays on
// /shop and suggested bottles join the request list as name + quantity.
// Shares are independent: each row counts only the guests who will drink it.
import type { CalcConfig } from '@/lib/occasions/types';

// Subpage quantities come from the 7-step planner (lib/occasionSubpagePlan.ts,
// 4 Dec 2026): `heading`/`intro` label the subpage calculator; the rows below
// only gate wizardConfigFor and mark `popular` top categories. They no longer
// size the occasion pages or /events (they render OccasionWizard since 4 Dec 2026).
export const weddingToastCalc: CalcConfig = {
  heading: 'Estimate your reception quantities',
  intro: 'Enter confirmed guests, how long the reception runs and the pace. The numbers use the same math as our 7-step planner: one shared alcohol pool for the adults who drink, a single champagne toast, water for everyone. Alcoholic lines are for adults aged 18 and over.',
  rows: [
    { id: 'toast', label: 'Toast', category: 'Champagne', sharePercent: 100, drinksPerGuest: 1, drinksPerExtraHour: 0, servingsPerBottle: 5, listName: 'Toast champagne or sparkling wine', roundTo: 6, alcoholic: true, popular: true },
    { id: 'meal', label: 'Meal', category: 'Wine', sharePercent: 70, drinksPerGuest: 1.5, drinksPerExtraHour: 0.5, servingsPerBottle: 5, listName: 'Reception wine', roundTo: 6, alcoholic: true, popular: true, lean: 'female' },
    { id: 'beer', label: 'Bar', category: 'Beer', sharePercent: 40, drinksPerGuest: 1, drinksPerExtraHour: 0.1, servingsPerBottle: 1, listName: 'Reception beer (bottles or cans)', roundTo: 24, alcoholic: true, popular: true, lean: 'male' },
    { id: 'spirits', label: 'Spirits', category: 'Spirits', sharePercent: 30, drinksPerGuest: 4, drinksPerExtraHour: 2, servingsPerBottle: 20, listName: 'Reception spirits (whisky, gin or vodka)', alcoholic: true },
    { id: 'water', label: 'Water', category: 'Water', sharePercent: 100, drinksPerGuest: 1.5, drinksPerExtraHour: 0.15, servingsPerBottle: 1, listName: 'Bottled water (75cl)', roundTo: 12, popular: true },
    { id: 'soft', label: 'Soft drinks', category: 'Soft drinks', sharePercent: 85, drinksPerGuest: 0.5, drinksPerExtraHour: 0.25, servingsPerBottle: 2, listName: 'Soft drinks', roundTo: 12 },
  ],
};
