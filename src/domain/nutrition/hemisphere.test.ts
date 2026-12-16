import { COUNTRIES } from '@/domain/countries';
import { SOUTHERN_HEMISPHERE, hemisphereFor } from './hemisphere';

describe('hemisphereFor', () => {
  it.each(['AU', 'NZ', 'ZA', 'AR', 'CL', 'UY', 'PY', 'BO', 'PE', 'BR', 'ID'])('%s → south', (c) => {
    expect(hemisphereFor(c)).toBe('south');
  });

  it.each(['GB', 'US', 'CA', 'DE', 'JP', 'IN', 'CO', 'UG', 'SG'])('%s → north', (c) => {
    expect(hemisphereFor(c)).toBe('north');
  });

  it('is case-insensitive and defaults to north', () => {
    expect(hemisphereFor('au')).toBe('south');
    expect(hemisphereFor(null)).toBe('north');
    expect(hemisphereFor(undefined)).toBe('north');
    expect(hemisphereFor('')).toBe('north');
    expect(hemisphereFor('XX')).toBe('north');
  });

  it('only lists real country codes', () => {
    const codes = new Set(COUNTRIES.map((c) => c.code));
    for (const code of SOUTHERN_HEMISPHERE) expect(codes.has(code)).toBe(true);
  });
});
