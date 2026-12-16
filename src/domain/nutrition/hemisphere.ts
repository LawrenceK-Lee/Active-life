// Country → hemisphere, for seasonal recipe bonuses (pair with `seasonFor` in @/domain/season).
import type { Hemisphere } from '@/domain/season';

/**
 * ISO 3166-1 alpha-2 codes treated as southern hemisphere. Countries that straddle the equator
 * are placed where most of their people live:
 * - south: BR, PE, EC (Quito and Guayaquil are just south), ID (Java holds over half the
 *   population), CD and CG (Kinshasa, Brazzaville, Lubumbashi), KE (Nairobi and the coast),
 *   NR, TZ, RW, BI, SC.
 * - north (so not listed): CO, GA (Libreville), UG (Kampala), SO, KI (Tarawa), ST, MV.
 * Equatorial countries have little temperate seasonality anyway, so the choice matters little.
 */
export const SOUTHERN_HEMISPHERE: ReadonlySet<string> = new Set([
  // South America
  'AR',
  'BO',
  'BR',
  'CL',
  'EC',
  'FK',
  'PE',
  'PY',
  'UY',
  'GS',
  // Africa and the Indian Ocean
  'AO',
  'BI',
  'BW',
  'CD',
  'CG',
  'KE',
  'KM',
  'LS',
  'MG',
  'MU',
  'MW',
  'MZ',
  'NA',
  'RE',
  'RW',
  'SC',
  'SH',
  'SZ',
  'TZ',
  'YT',
  'ZA',
  'ZM',
  'ZW',
  'IO',
  // Asia-Pacific and Oceania
  'AU',
  'CC',
  'CK',
  'CX',
  'FJ',
  'ID',
  'NC',
  'NF',
  'NR',
  'NU',
  'NZ',
  'PF',
  'PG',
  'PN',
  'SB',
  'TL',
  'TO',
  'TV',
  'VU',
  'WF',
  'WS',
  // Antarctic and sub-Antarctic territories
  'AQ',
  'BV',
  'HM',
  'TF',
]);

/** Hemisphere for a country code (case-insensitive). Unknown or missing codes default to north. */
export function hemisphereFor(countryIso2: string | null | undefined): Hemisphere {
  if (!countryIso2) return 'north';
  return SOUTHERN_HEMISPHERE.has(countryIso2.trim().toUpperCase()) ? 'south' : 'north';
}
