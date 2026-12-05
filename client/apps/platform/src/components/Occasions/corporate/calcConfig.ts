// Corporate event serving plan. Deterministic quantities only — no prices, no AI.
// Shares are independent (water serves every guest while wine serves some);
// they are not percentages that must sum to 100.
import type { CalcConfig } from '@/lib/occasions/types';

// Subpage quantities come from the 7-step planner (lib/occasionSubpagePlan.ts,
// 4 Dec 2026): `heading`/`intro` label the subpage calculator; the rows below
// only gate wizardConfigFor and mark `popular` top categories. They no longer
// size the occasion pages or /events (they render OccasionWizard since 4 Dec 2026).
export const corporateEventCalc: CalcConfig = {
  heading: 'End-of-year reception quantities',
  intro: 'Enter expected attendance, planned hours and pace to size a reception order. The numbers use the same math as our 7-step planner — one shared alcohol pool for the adults who drink, water and soft drinks for everyone. These are planning estimates to discuss with our team; they are not an order.',
  rows: [
    {
      id: 'toast-sparkling',
      label: 'Welcome toast',
      category: 'Sparkling wine',
      sharePercent: 50,
      drinksPerGuest: 1,
      drinksPerExtraHour: 0,
      servingsPerBottle: 6,
      listName: 'Sparkling wine for the welcome toast',
      roundTo: 6,
      alcoholic: true,
    },
    {
      id: 'reception-beer',
      label: 'Reception bar',
      category: 'Beer & lager',
      sharePercent: 60,
      drinksPerGuest: 0.5,
      drinksPerExtraHour: 0.15,
      servingsPerBottle: 1,
      listName: 'Beer and lager for the reception',
      roundTo: 24,
      alcoholic: true,
      popular: true,
      lean: 'male',
    },
    {
      id: 'reception-wine',
      label: 'Reception bar',
      category: 'Table wine',
      sharePercent: 40,
      drinksPerGuest: 1,
      drinksPerExtraHour: 1,
      servingsPerBottle: 5,
      listName: 'Red or white wine for the reception',
      alcoholic: true,
      lean: 'female',
    },
    {
      id: 'mixing-spirits',
      label: 'Long drinks',
      category: 'Spirits for mixing',
      sharePercent: 30,
      drinksPerGuest: 4,
      drinksPerExtraHour: 2,
      servingsPerBottle: 20,
      listName: 'Whisky or gin for mixed drinks',
      alcoholic: true,
      popular: true,
    },
    {
      id: 'water-soft',
      label: 'Every guest',
      category: 'Water & soft drinks',
      sharePercent: 100,
      drinksPerGuest: 1.5,
      drinksPerExtraHour: 0.15,
      servingsPerBottle: 1,
      listName: 'Water and soft drinks for all guests',
      roundTo: 24,
      popular: true,
    },
  ],
};
