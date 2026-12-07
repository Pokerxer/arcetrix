import { describe, expect, it } from 'vitest';
import { subProductFormSchema } from '@/validators/sub-product.schema';
import { tenantLabelScore } from './tenant-label-score';

const candidates = ['Hennessy VSOP 70cl', 'Hennessy'];

describe('tenantLabelScore', () => {
  it('scores a new close name and lets it save', () => {
    expect(tenantLabelScore({ label: 'Henkessy', initialLabel: '', candidates })).toEqual({ score: 88, blocked: false });
  });
  it('blocks a new unrelated name', () => {
    expect(tenantLabelScore({ label: 'Jameson', initialLabel: 'Henkessy', candidates })).toEqual({ score: 0, blocked: true });
  });
  it('does not score an unchanged name', () => {
    expect(tenantLabelScore({ label: 'Jameson', initialLabel: 'Jameson', candidates }).score).toBeNull();
  });
  it('scores an unchanged name when Keep my name is chosen', () => {
    expect(tenantLabelScore({ label: 'Jameson', initialLabel: 'Jameson', keep: true, candidates }).blocked).toBe(true);
  });
  it('does not score a cleared name or a missing product name', () => {
    expect(tenantLabelScore({ label: '  ', initialLabel: 'Jameson', candidates }).score).toBeNull();
    expect(tenantLabelScore({ label: 'Jameson', candidates: [] }).score).toBeNull();
  });
});

describe('form schema blocks a low-score listing name', () => {
  const issues = (sp: Record<string, unknown>) => {
    const r = subProductFormSchema.safeParse({ subProductData: { product: 'p1', ...sp } });
    return r.success ? [] : r.error.issues.filter((i) => i.path.join('.') === 'subProductData.tenantLabel');
  };
  it('rejects a score under 40', () => {
    const found = issues({ tenantLabel: 'Jameson', tenantLabelScore: 0 });
    expect(found).toHaveLength(1);
    expect(found[0].message).toMatch(/0% match/);
  });
  it('accepts a passing or unscored name', () => {
    expect(issues({ tenantLabel: 'Henkessy', tenantLabelScore: 88 })).toHaveLength(0);
    expect(issues({ tenantLabel: 'Jameson', tenantLabelScore: null })).toHaveLength(0);
  });
});
