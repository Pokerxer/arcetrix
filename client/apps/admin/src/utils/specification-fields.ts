import registry from '@/utils/business-specifications.json';
import typeRegistry from '@/utils/business-type-specifications.json';
import { catalogBusiness } from '@/utils/catalog-business';

// Mirrors server/utils/businessSpecifications.js fieldsFor(): a listed
// product type uses only its own list; other types use their industry list.
export function specificationFieldsFor(type?: string): string[] {
  const byType = typeRegistry as Record<string, string[]>;
  if (type && Object.prototype.hasOwnProperty.call(byType, type)) return byType[type];
  return (registry as Record<string, string[]>)[catalogBusiness(type)] || [];
}

const LABELS: Record<string, string> = {
  boxAndPapers: 'Box & papers',
  dialColor: 'Dial colour',
};

export function specificationLabel(field: string): string {
  if (LABELS[field]) return LABELS[field];
  const words = field.replace(/([A-Z])/g, ' $1').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const OPTIONS: Record<string, string[]> = {
  movement: ['Automatic', 'Manual', 'Quartz', 'Smart'],
  condition: ['New', 'Pre-owned'],
};

export function specificationOptions(field: string): string[] | undefined {
  return OPTIONS[field];
}
