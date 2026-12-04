export function requireGeneratedValue<T>(value: T, note?: string): NonNullable<T> {
  const isEmpty = value == null ||
    (typeof value === 'string' && !value.trim()) ||
    (Array.isArray(value) && value.length === 0) ||
    (typeof value === 'object' && Object.keys(value).length === 0);
  if (isEmpty) throw new Error(note || 'No usable value was returned for this field.');
  return value as NonNullable<T>;
}

export function parseProductList(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === 'string');
  return typeof value === 'string'
    ? value.split(/[,\n]/).map(item => item.trim()).filter(Boolean)
    : [];
}
