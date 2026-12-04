import {
  PiAppleLogoBold, PiBagBold, PiBeerBottleBold, PiBeerSteinBold, PiBowlFoodBold, PiBrandyBold, PiCactusBold,
  PiChampagneBold, PiCoffeeBold, PiCowBold, PiCrownBold, PiDropBold, PiFlaskBold, PiFlowerTulipBold, PiGrainsBold,
  PiHeadCircuitBold, PiIslandBold, PiJarBold, PiLeafBold, PiLightningBold, PiMartiniBold, PiOrangeBold, PiPillBold,
  PiPlantBold, PiSparkleBold, PiTeaBagBold, PiTreePalmBold, PiWineBold,
} from 'react-icons/pi';
import type { ComponentType } from 'react';
import type { FineCategoryId, WizardTypeId } from '@/lib/occasionCategories';

/** One icon per fine drink category, shared by the categories grid and the estimate sidebar. */
export const CATEGORY_ICONS: Record<FineCategoryId, ComponentType<{ className?: string }>> = {
  champagne: PiChampagneBold,
  'sparkling-wine': PiSparkleBold,
  'red-wine': PiWineBold,
  'rose-wine': PiFlowerTulipBold,
  'white-wine': PiLeafBold,
  'fortified-wine': PiCrownBold,
  beer: PiBeerBottleBold,
  cider: PiAppleLogoBold,
  gin: PiHeadCircuitBold,
  vodka: PiFlaskBold,
  tequila: PiCactusBold,
  whisky: PiJarBold,
  brandy: PiBrandyBold,
  rum: PiIslandBold,
  liqueurs: PiCoffeeBold,
  'sake-soju': PiGrainsBold,
  cocktails: PiMartiniBold,
  'soft-drinks': PiOrangeBold,
  water: PiDropBold,
  juice: PiPlantBold,
  'yogurt-drinks': PiCowBold,
  'malt-drinks': PiBeerSteinBold,
  'palm-wine': PiTreePalmBold,
  'coffee-tea': PiTeaBagBold,
  bitters: PiPillBold,
  'energy-drinks': PiLightningBold,
  mixers: PiBagBold,
  syrups: PiBowlFoodBold,
};

/** One icon per wizard drink type (the types step). */
export const TYPE_ICONS: Record<WizardTypeId, ComponentType<{ className?: string }>> = {
  wine: PiWineBold,
  beer: PiBeerBottleBold,
  spirits: PiJarBold,
  sparkling: PiChampagneBold,
  'non-alcoholic': PiDropBold,
};
