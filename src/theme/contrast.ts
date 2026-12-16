// WCAG 2.x contrast helpers. Pure functions, no React.

const HEX6 = /^#[0-9a-fA-F]{6}$/;

export function isHex6(value: string): boolean {
  return HEX6.test(value);
}

function channel(hex: string, offset: number): number {
  const v = parseInt(hex.slice(offset, offset + 2), 16) / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

/** WCAG relative luminance of a `#RRGGBB` colour (0 = black, 1 = white). */
export function relativeLuminance(hex: string): number {
  if (!isHex6(hex)) throw new Error(`Expected #RRGGBB, got "${hex}"`);
  return 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
}

/** WCAG contrast ratio between two `#RRGGBB` colours, from 1 to 21. Order does not matter. */
export function contrastRatio(hexA: string, hexB: string): number {
  const a = relativeLuminance(hexA);
  const b = relativeLuminance(hexB);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** `#7C9A7E` → `"124 154 126"` (space-separated channels for `rgb(var(--x) / <alpha>)`). */
export function hexToRgbChannels(hex: string): string {
  if (!isHex6(hex)) throw new Error(`Expected #RRGGBB, got "${hex}"`);
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(' ');
}
