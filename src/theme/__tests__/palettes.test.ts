import { contrastRatio, isHex6 } from '../contrast';
import {
  PALETTES,
  THEME_IDS,
  THEMES,
  TOKENS,
  tokenVar,
  type ColorScheme,
  type Token,
} from '../palettes';

const SCHEMES: ColorScheme[] = ['light', 'dark'];
const AA = 4.5;

const RULES: [fg: Token, bg: Token][] = [
  ['text', 'bg'],
  ['text', 'surface'],
  ['text', 'surface2'],
  ['textMuted', 'bg'],
  ['textMuted', 'surface'],
  ['primaryContrast', 'primary'],
  ['accentContrast', 'accent'],
  ['periodContrast', 'period'],
  ['success', 'bg'],
  ['success', 'surface'],
  ['warning', 'bg'],
  ['warning', 'surface'],
  ['danger', 'bg'],
  ['danger', 'surface'],
];

const combos = THEME_IDS.flatMap((id) => SCHEMES.map((scheme) => [id, scheme] as const));

describe.each(combos)('%s / %s palette', (id, scheme) => {
  const palette = PALETTES[id][scheme];

  it('defines every token as a 6-digit hex colour', () => {
    expect(Object.keys(palette).sort()).toEqual([...TOKENS].sort());
    for (const token of TOKENS) expect(isHex6(palette[token])).toBe(true);
  });

  it.each(RULES)('%s on %s is at least 4.5:1', (fg, bg) => {
    expect(contrastRatio(palette[fg], palette[bg])).toBeGreaterThanOrEqual(AA);
  });
});

describe('theme metadata', () => {
  it('lists every theme, grouped earthy → warm → cool, with swatches from their light palettes', () => {
    expect(THEMES.map((t) => t.id)).toEqual([
      'sage',
      'clay',
      'moss',
      'coral',
      'rose',
      'honey',
      'ocean',
      'lagoon',
      'lavender',
    ]);
    expect(THEMES.map((t) => t.family)).toEqual([
      'earthy',
      'earthy',
      'earthy',
      'warm',
      'warm',
      'warm',
      'cool',
      'cool',
      'cool',
    ]);
    expect(Object.keys(PALETTES).sort()).toEqual([...THEME_IDS].sort());
    for (const t of THEMES) {
      expect(t.swatch.primary).toBe(PALETTES[t.id].light.primary);
      expect(t.swatch.accent).toBe(PALETTES[t.id].light.accent);
    }
  });

  it('maps tokens to the CSS variable names used by tailwind.config.js', () => {
    expect(tokenVar('surface2')).toBe('--surface-2');
    expect(tokenVar('textMuted')).toBe('--text-muted');
    expect(tokenVar('periodContrast')).toBe('--period-contrast');
    expect(tokenVar('bg')).toBe('--bg');
  });
});
