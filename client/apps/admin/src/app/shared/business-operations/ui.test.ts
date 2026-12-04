import { describe, expect, it } from 'vitest';
import { nameCase } from './ui';

describe('nameCase', () => {
  it('capitalizes every word of lowercase product names', () => {
    expect(nameCase('macallan 20 years')).toBe('Macallan 20 Years');
    expect(nameCase('jameson black barrel reserve series irish whiskey')).toBe('Jameson Black Barrel Reserve Series Irish Whiskey');
  });

  it('leaves proper capitalisation and units untouched', () => {
    expect(nameCase('Jameson Black Barrel')).toBe('Jameson Black Barrel');
    expect(nameCase('70cl')).toBe('70cl');
    expect(nameCase('750 ml')).toBe('750 Ml');
  });

  it('capitalises after separators inside compound names', () => {
    expect(nameCase('silver-oak cabernet')).toBe('Silver-Oak Cabernet');
    expect(nameCase('four cousins gold collection merlot')).toBe('Four Cousins Gold Collection Merlot');
  });

  it('returns empty input unchanged', () => {
    expect(nameCase('')).toBe('');
  });
});
