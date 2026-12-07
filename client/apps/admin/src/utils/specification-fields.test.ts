import { describe, expect, it } from 'vitest';
import { specificationFieldsFor, specificationLabel, specificationOptions } from './specification-fields';

describe('specification fields', () => {
  it('watches use the watch list', () => {
    const fields = specificationFieldsFor('fashion_watch');
    expect(fields[0]).toBe('reference');
    expect(fields).toContain('waterResistance');
    expect(fields).not.toContain('fit');
  });
  it('other types keep their industry list', () => {
    expect(specificationFieldsFor('fashion_dress')).toContain('fit');
    expect(specificationFieldsFor('home_furniture')).toContain('material');
    expect(specificationFieldsFor('whisky')).toEqual([]);
    expect(specificationFieldsFor(undefined)).toEqual([]);
  });
  it('labels read naturally', () => {
    expect(specificationLabel('boxAndPapers')).toBe('Box & papers');
    expect(specificationLabel('caseSize')).toBe('Case size');
    expect(specificationLabel('fabricComposition')).toBe('Fabric composition');
  });
  it('movement and condition offer fixed choices', () => {
    expect(specificationOptions('movement')).toEqual(['Automatic', 'Manual', 'Quartz', 'Smart']);
    expect(specificationOptions('condition')).toEqual(['New', 'Pre-owned']);
    expect(specificationOptions('caseSize')).toBeUndefined();
  });
});
