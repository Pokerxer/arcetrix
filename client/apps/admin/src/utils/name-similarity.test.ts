import { describe, expect, it } from 'vitest';
import { MIN_TENANT_LABEL_SCORE, nameMatchScore } from './name-similarity';

// Same vectors as server/__tests__/nameSimilarity.test.js
const H = ['Hennessy VSOP 70cl', 'Hennessy'];
const cases: Array<[string, string[], number]> = [
  ['Henkessy', H, 88], // misspelling of the brand
  ['Hennessy', H, 100],
  ['Henny', H, 80], // nickname: shared prefix
  ['Hennesy Special', H, 67], // typo + a word of the tenant's own
  ['Hennessy XO', H, 77], // different grade costs a little
  ['HENNÉSSY v.s.o.p', ['Hennessy VSOP'], 100],
  ['Jameson', H, 0], // another brand is no match at all
  ['Jameson 70cl', H, 0], // a shared size does not make it a match
  ['Jameson VSOP', H, 0],
  ['VSOP 70cl', H, 0], // generic words alone name no product
  ['Henkell', H, 0], // similar-looking but different brand
  ['', H, 0],
];

describe('nameMatchScore', () => {
  it.each(cases)('%j scores %i', (name, candidates, expected) => {
    expect(nameMatchScore(name, candidates)).toBe(expected);
  });
  it('threshold sits between the reference cases', () => {
    expect(nameMatchScore('Henkessy', H)).toBeGreaterThanOrEqual(MIN_TENANT_LABEL_SCORE);
    expect(nameMatchScore('Jameson', H)).toBeLessThan(MIN_TENANT_LABEL_SCORE);
  });
});
