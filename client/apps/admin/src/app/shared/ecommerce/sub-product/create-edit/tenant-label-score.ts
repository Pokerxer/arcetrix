import { MIN_TENANT_LABEL_SCORE, nameMatchScore } from '@/utils/name-similarity';

// When a tenant's listing name is scored against the product (2026-12-07).
// Mirrors server updateSubProduct: only a NEW name, or re-confirming a stale
// one ("Keep my name"), is scored. Clearing and unchanged re-saves are not.
export function tenantLabelScore(input: {
  label?: string | null;
  initialLabel?: string | null;
  keep?: boolean;
  candidates: Array<string | null | undefined>;
}): { score: number | null; blocked: boolean } {
  const label = (input.label || '').trim();
  const initial = (input.initialLabel || '').trim();
  const names = input.candidates.filter((c) => typeof c === 'string' && c.trim());
  if (!label || !names.length || (label === initial && !input.keep)) return { score: null, blocked: false };
  const score = nameMatchScore(label, names);
  return { score, blocked: score < MIN_TENANT_LABEL_SCORE };
}

export function tenantLabelScoreMessage(score: number, platformName: string): string {
  const lead = score === 0
    ? `This does not match "${platformName}" (0% match).`
    : `Only a ${score}% match for "${platformName}".`;
  return `${lead} Your listing name must name the same product (at least ${MIN_TENANT_LABEL_SCORE}% match).`;
}
