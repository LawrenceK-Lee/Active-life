import { contrastRatio, hexToRgbChannels, isHex6, relativeLuminance } from '../contrast';

describe('contrast helpers', () => {
  it('computes relative luminance of black and white', () => {
    expect(relativeLuminance('#000000')).toBe(0);
    expect(relativeLuminance('#FFFFFF')).toBeCloseTo(1, 10);
  });

  it('gives 21:1 for black on white and 1:1 for identical colours', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#7C9A7E', '#7C9A7E')).toBe(1);
  });

  it('is symmetric', () => {
    expect(contrastRatio('#2F2A25', '#F6F3EE')).toBeCloseTo(
      contrastRatio('#F6F3EE', '#2F2A25'),
      10,
    );
  });

  it('matches known WCAG reference values', () => {
    // #777777 on white is the classic ~4.48:1 just-below-AA grey.
    expect(contrastRatio('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2);
    expect(contrastRatio('#767676', '#FFFFFF')).toBeCloseTo(4.54, 2);
  });

  it('rejects malformed hex', () => {
    expect(isHex6('#ABC')).toBe(false);
    expect(isHex6('#A1B2C3')).toBe(true);
    expect(() => relativeLuminance('red')).toThrow();
  });

  it('converts hex to space-separated RGB channels', () => {
    expect(hexToRgbChannels('#7C9A7E')).toBe('124 154 126');
  });
});
