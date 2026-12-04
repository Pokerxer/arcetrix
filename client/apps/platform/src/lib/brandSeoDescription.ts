export function buildBrandDescription(name: string, copy = ''): string {
  const brand = name.replace(/\s+/g, ' ').trim();
  const fallback = `Shop ${brand} drinks online in Nigeria. Explore the range, compare bottles and prices, and check delivery options on DrinksHarbour.`;
  const editorial = copy.replace(/\s+/g, ' ').trim();
  if (editorial.length < 120) return fallback;
  if (editorial.length <= 160 && !editorial.endsWith('…')) return editorial;

  const budget = editorial.slice(0, 160);
  const endings = [...budget.matchAll(/[.!?](?=\s|$)/g)];
  const ending = endings.at(-1);
  if (ending?.index !== undefined && ending.index >= 70) {
    return editorial.slice(0, ending.index + 1);
  }
  return fallback;
}
