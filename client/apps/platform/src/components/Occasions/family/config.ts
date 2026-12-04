import type { CalcConfig } from '@/lib/occasions/types';

/**
 * Family-celebration serving plan — the calibrated base for baby showers,
 * naming ceremonies, religious gatherings and funerals: modest beer, light
 * wine and spirits, generous water and soft drinks. Shares are independent;
 * no prices appear in planning output.
 */
export const familyCelebrationCalc: CalcConfig = {
  heading: 'Family celebration quantities',
  intro: 'Enter your guest count and how long the gathering runs. This plan is gentle on alcohol — modest beer and wine, a little spirits — and generous on water and soft drinks so everyone is covered. Shares are independent and the results are planning suggestions only.',
  rows: [
    {
      id: 'beers',
      label: 'Beers',
      category: 'Beer',
      sharePercent: 15,
      drinksPerGuest: 1,
      drinksPerExtraHour: 0.1,
      servingsPerBottle: 1,
      listName: 'Beer',
      roundTo: 24,
      alcoholic: true,
    },
    {
      id: 'wine',
      label: 'Wine',
      category: 'Wine',
      sharePercent: 25,
      drinksPerGuest: 1.5,
      drinksPerExtraHour: 0.25,
      servingsPerBottle: 5,
      listName: 'Wine',
      roundTo: 6,
      alcoholic: true,
    },
    {
      id: 'spirits',
      label: 'Spirits',
      category: 'Spirits',
      sharePercent: 8,
      drinksPerGuest: 4,
      drinksPerExtraHour: 2,
      servingsPerBottle: 23,
      listName: 'Spirits',
      alcoholic: true,
    },
    {
      id: 'mixers',
      label: 'Water & soft drinks',
      category: 'Water & soft drinks',
      sharePercent: 100,
      drinksPerGuest: 2.5,
      drinksPerExtraHour: 0.25,
      servingsPerBottle: 3,
      listName: 'Water & soft drinks (75cl)',
      roundTo: 24,
      popular: true,
    },
  ],
};
