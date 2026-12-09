import { describe, expect, it } from 'vitest';
import { colorPresetsFor, isCompleteColorHex, suggestColorHex } from './color-variant';

describe('business colour presets', () => {
  it('speaks each trade\'s vocabulary', () => {
    expect(colorPresetsFor('beauty').map((p) => p.name)).toContain('Nude');
    expect(colorPresetsFor('electronics').map((p) => p.name)).toContain('Space Grey');
    expect(colorPresetsFor('unknown').map((p) => p.name)).toContain('Navy');
  });

  it('every preset is a complete, saveable swatch', () => {
    for (const business of ['fashion', 'beauty', 'electronics', 'home']) {
      for (const preset of colorPresetsFor(business)) expect(isCompleteColorHex(preset.hex)).toBe(true);
    }
  });

  it('suggests a swatch for a typed name, case- and space-insensitive', () => {
    expect(suggestColorHex('  space   grey ', 'electronics')).toBe('#4A4A4F');
    expect(suggestColorHex('walnut', 'fashion')).toBe('#5C4033');
    expect(suggestColorHex('Sunset Orange')).toBeUndefined();
    expect(suggestColorHex('')).toBeUndefined();
  });
});
