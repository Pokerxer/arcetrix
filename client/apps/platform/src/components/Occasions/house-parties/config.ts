import type { CalcConfig } from '@/lib/occasions/types';

/**
 * House-party consumption plan. Shares are independent — water can serve every
 * guest while wine serves a third — they are not percentages summing to 100.
 * Beers round to a 24-can case and 75cl water/mixer rounds to a 24-bottle case.
 * No prices appear anywhere; lines join the request list as name + quantity.
 */
// Subpage quantities come from the 7-step planner (lib/occasionSubpagePlan.ts,
// 4 Dec 2026): `heading`/`intro` label the subpage calculator; the rows below
// only gate wizardConfigFor and mark `popular` top categories. They no longer
// size the occasion pages or /events (they render OccasionWizard since 4 Dec 2026).
export const housePartyCalcConfig: CalcConfig = {
  heading: 'House party drink calculator',
  intro: 'Enter your guest count, how long the party runs and the pace. The numbers use the same math as our 7-step planner — one shared alcohol pool split across beer, spirits and wine, plus water and soft drinks for everybody. The results are planning suggestions only.',
  rows: [
    {
      id: 'beers',
      label: 'Beers & cans',
      category: 'Beers & cans',
      sharePercent: 70,
      drinksPerGuest: 1,
      drinksPerExtraHour: 0.25,
      servingsPerBottle: 1,
      listName: 'Beer (cans)',
      roundTo: 24,
      alcoholic: true,
      popular: true,
      lean: 'male',
    },
    {
      id: 'spirits',
      label: 'Spirits for mixing',
      category: 'Spirits for mixing',
      sharePercent: 40,
      drinksPerGuest: 4,
      drinksPerExtraHour: 2.5,
      servingsPerBottle: 23,
      listName: 'Spirits for mixing (cocktails)',
      alcoholic: true,
    },
    {
      id: 'wine',
      label: 'Wine for dinner',
      category: 'Wine',
      sharePercent: 30,
      drinksPerGuest: 2,
      drinksPerExtraHour: 0.5,
      servingsPerBottle: 5,
      listName: 'Wine for dinner',
      alcoholic: true,
      lean: 'female',
    },
    {
      id: 'mixers',
      label: 'Water & mixers',
      category: 'Water & mixers',
      sharePercent: 100,
      drinksPerGuest: 2,
      drinksPerExtraHour: 1,
      servingsPerBottle: 3,
      listName: 'Water & soft drinks (75cl)',
      roundTo: 24,
      popular: true,
    },
  ],
};
