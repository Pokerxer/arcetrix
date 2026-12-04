/**
 * A size label a customer should see, or '' when the label is an internal
 * non-volume code. Shop sizes for things that are not drinks (a biscuit tin,
 * a glass set) are stored as "unit-single", "unit-pack"… — meaningless on the
 * cart, cart drawer, checkout or planner list, so they are hidden there.
 * The stored value is unchanged (cart identity and orders still carry it).
 *
 * Tests: visibleSizeLabel.test.cjs (same folder).
 */
export function visibleSizeLabel(...labels: Array<string | null | undefined>): string {
  const label = String(labels.find(value => typeof value === 'string' && value.trim()) ?? '').trim();
  return /^unit(?:[-_\s]|$)/i.test(label) ? '' : label;
}
