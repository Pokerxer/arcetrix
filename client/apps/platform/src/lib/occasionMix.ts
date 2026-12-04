import type { WizardPace } from './wizardState';

/** The bar's drink groups — the shares the shared alcohol pool is split by. */
export const MIX_GROUPS = ['wine', 'beer', 'spirits', 'cocktails'] as const;
export type MixGroup = typeof MIX_GROUPS[number];
export type MixShares = Record<MixGroup, number>;

/** House baseline (Total Wine-style caterer split) for a mixed crowd over a
 * typical 3–5 hour event. Weights, normalised over the selected groups. */
export const BASE_MIX: MixShares = { wine: 50, beer: 30, spirits: 20, cocktails: 10 };
const MIX_LABELS: Record<MixGroup, string> = { wine: 'Wine', beer: 'Beer', spirits: 'Spirits', cocktails: 'Ready-to-drink' };

/** How the crowd drinks and how long the event runs shape the split (house
 * planning assumptions, not intake advice):
 * - relaxed crowds sip wine; lively crowds lean to beer, spirits and cans;
 * - past five hours the night moves to longer, lighter drinks — every extra
 *   hour (up to four) moves spirits share to beer and wine, so a long party
 *   is not stocked like a short one. The total pool is unchanged. */
export function groupMix(hours: number, pace: WizardPace): MixShares {
  const mix = { ...BASE_MIX };
  if (pace === 'relaxed') { mix.wine += 8; mix.beer -= 4; mix.spirits -= 4; }
  if (pace === 'lively') { mix.wine -= 8; mix.beer += 4; mix.spirits += 4; mix.cocktails += 2; }
  const late = Math.min(4, Math.max(0, (Number.isFinite(hours) ? hours : 4) - 5));
  mix.spirits -= 1.5 * late; mix.beer += 1 * late; mix.wine += 0.5 * late;
  return Object.fromEntries(MIX_GROUPS.map(group => [group, Math.round(mix[group] * 10) / 10])) as MixShares;
}

/** One-line reasons for the split shown to the customer. */
export function mixReasons(hours: number, pace: WizardPace, adults: number, alcoholPct: number): string[] {
  const reasons: string[] = [];
  const drinkers = Math.round(adults * alcoholPct / 100);
  if (adults > 0) reasons.push(`${drinkers.toLocaleString('en-NG')} of ${adults.toLocaleString('en-NG')} adults drink alcohol — the rest get soft drinks, juice and water`);
  if (pace === 'relaxed') reasons.push('a relaxed crowd leans to wine');
  if (pace === 'lively') reasons.push('a lively crowd leans to beer, spirits and cans');
  if (hours > 5) reasons.push(`${hours === 8 || hours === 11 || hours === 18 ? 'an' : 'a'} ${hours}-hour event shifts later rounds from spirits to beer and wine`);
  return reasons;
}

/** Valid applied shares or undefined (restore / request safety). */
export function sanitizeMix(value: unknown): MixShares | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const entries = MIX_GROUPS.map(group => [group, (value as Record<string, unknown>)[group]] as const);
  if (!entries.every(([, share]) => typeof share === 'number' && Number.isFinite(share) && share >= 0 && share <= 100)) return undefined;
  return Object.fromEntries(entries) as MixShares;
}

/** Shares as whole percentages over the selected groups only. */
export function mixPercent(shares: MixShares, groups: readonly MixGroup[]): Array<{ group: MixGroup; label: string; pct: number }> {
  const sum = groups.reduce((total, group) => total + shares[group], 0);
  if (!(sum > 0)) return [];
  // Largest remainder so the shown percentages always add up to 100.
  const raw = groups.map(group => shares[group] / sum * 100);
  const pct = raw.map(Math.floor);
  const order = raw.map((value, index) => [value - Math.floor(value), index]).sort((a, b) => b[0] - a[0]);
  for (let left = 100 - pct.reduce((total, value) => total + value, 0), i = 0; left > 0; left -= 1, i += 1) pct[order[i % order.length][1]] += 1;
  return groups.map((group, index) => ({ group, label: MIX_LABELS[group], pct: pct[index] }));
}

/** Move share toward the cheapest group: at `t` = 1 every other selected
 * group keeps 40% of its share (variety stays on the bar) and the rest goes
 * to `cheapest`. Total weight is constant, so servings never change. */
export function shiftMix(base: MixShares, groups: readonly MixGroup[], cheapest: MixGroup, t: number): MixShares {
  const step = Math.min(1, Math.max(0, t)) * 0.6;
  const next = { ...base };
  let moved = 0;
  for (const group of groups) {
    if (group === cheapest) continue;
    const take = base[group] * step;
    next[group] = base[group] - take; moved += take;
  }
  next[cheapest] = base[cheapest] + moved;
  return Object.fromEntries(MIX_GROUPS.map(group => [group, Math.round(next[group] * 100) / 100])) as MixShares;
}
