import type { FieldPath, FieldPathValue, UseFormReturn } from 'react-hook-form';
import { isBeverageProductType } from '@/utils/product-types';
import type { CreateProductInput } from '@/validators/create-product.schema';

type ProductField = FieldPath<CreateProductInput>;
type DraftValue = string | number | boolean | string[] | Record<string, string>;
type DraftUpdate = [ProductField, DraftValue];
type DraftForm = Pick<UseFormReturn<CreateProductInput>, 'getValues' | 'setValue'>;

const productFields = [
  'subType', 'style', 'isAlcoholic', 'abv', 'proof', 'volumeMl', 'standardSizes',
  'servingSize', 'servingsPerContainer', 'originCountry', 'region', 'appellation',
  'producer', 'distilleryName', 'breweryName', 'wineryName', 'vintage', 'age',
  'ageStatement', 'productionMethod', 'caskType', 'finish', 'shortDescription',
  'description', 'flavorProfile', 'foodPairings', 'allergens', 'ingredients',
  'tags', 'metaTitle', 'seoH1', 'metaDescription',
] as const satisfies readonly ProductField[];

const beverageFields = new Set<ProductField>([
  'abv', 'proof', 'volumeMl', 'standardSizes', 'servingSize', 'servingsPerContainer',
  'appellation', 'distilleryName', 'breweryName', 'wineryName', 'vintage', 'age',
  'ageStatement', 'productionMethod', 'caskType', 'finish', 'flavorProfile', 'foodPairings',
]);

const sectionFields = {
  tastingNotes: ['nose', 'aroma', 'palate', 'taste', 'finish', 'mouthfeel', 'appearance', 'color'],
  servingSuggestions: ['temperature', 'glassware', 'garnish', 'mixers'],
  isDietary: ['vegan', 'vegetarian', 'glutenFree', 'dairyFree', 'organic', 'kosher', 'halal', 'sugarFree', 'lowCalorie', 'lowCarb'],
  nutritionalInfo: ['calories', 'carbohydrates', 'sugar', 'protein', 'fat', 'sodium', 'caffeine'],
} as const;

function readDraftValue(value: unknown) {
  if (Array.isArray(value)) {
    const items = value.filter((item): item is string => typeof item === 'string' && !!item.trim());
    return items.length ? items : undefined;
  }
  if (typeof value === 'string') return value.trim() || undefined;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

export function productDraftUpdates(
  draft: Record<string, unknown>,
  existingSpecifications: Record<string, string>
): DraftUpdate[] {
  const updates: DraftUpdate[] = [];
  const isNonBeverage = typeof draft.type === 'string' && !isBeverageProductType(draft.type);
  for (const field of productFields) {
    if (isNonBeverage && beverageFields.has(field)) continue;
    const value = readDraftValue(draft[field]);
    if (value !== undefined) updates.push([field, value]);
  }

  for (const [section, fields] of Object.entries(sectionFields)) {
    if (isNonBeverage && (section === 'tastingNotes' || section === 'servingSuggestions')) continue;
    const incoming = asRecord(draft[section]);
    for (const field of fields) {
      const value = readDraftValue(incoming[field]);
      if (value !== undefined) updates.push([`${section}.${field}` as ProductField, value]);
    }
  }

  const keywords = readDraftValue(draft.metaKeywords) ?? readDraftValue(draft.keywords);
  if (Array.isArray(keywords)) updates.push(['metaKeywords', keywords]);

  const specifications = Object.entries(asRecord(draft.specifications))
    .filter((entry): entry is [string, string] => typeof entry[1] === 'string' && !!entry[1].trim());
  if (specifications.length) {
    updates.push(['specifications', { ...existingSpecifications, ...Object.fromEntries(specifications) }]);
  }
  return updates;
}

export function applyProductDraft(draft: Record<string, unknown>, { getValues, setValue }: DraftForm) {
  for (const [field, value] of productDraftUpdates(draft, getValues('specifications') || {})) {
    setValue(field, value as FieldPathValue<CreateProductInput, ProductField>, { shouldDirty: true });
  }
}
