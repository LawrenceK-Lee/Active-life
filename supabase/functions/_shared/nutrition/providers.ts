// Country → provider routing, bulk vs live providers, and attribution text.
// See supabase/functions/nutrition-lookup/SOURCES.md for where each source comes from.

import type { ProviderId } from './types.ts';

/** Providers served from foods_cache (filled by scripts/import-foods-*.mjs). */
export const BULK_PROVIDERS: readonly ProviderId[] = ['cnf', 'cofid', 'afcd'];

/** Providers fetched live from their API (results of `get` are cached in foods_cache). */
export const LIVE_PROVIDERS: readonly ProviderId[] = ['usda', 'off'];

export function isBulkProvider(provider: ProviderId): boolean {
  return BULK_PROVIDERS.includes(provider);
}

/** The country a provider's rows are stored under in foods_cache (null = global). */
export const PROVIDER_COUNTRY: Readonly<Record<ProviderId, string | null>> = {
  usda: 'US',
  cnf: 'CA',
  cofid: 'GB',
  afcd: 'AU',
  off: null,
};

export const ATTRIBUTION: Readonly<Record<ProviderId, string>> = {
  usda: 'U.S. Department of Agriculture, Agricultural Research Service. FoodData Central. fdc.nal.usda.gov (public domain, CC0 1.0).',
  cnf: 'Contains information from the Canadian Nutrient File 2026, Health Canada, licensed under the Open Government Licence – Canada.',
  cofid:
    "Contains public sector information licensed under the Open Government Licence v3.0: McCance and Widdowson's The Composition of Foods Integrated Dataset 2021, Public Health England.",
  afcd: 'Australian Food Composition Database – Release 3, © Food Standards Australia New Zealand, licensed under CC BY 4.0.',
  off: 'Open Food Facts (openfoodfacts.org), available under the Open Database Licence (ODbL).',
};

/**
 * Provider order for a profile country (ISO 3166-1 alpha-2). The first provider is
 * tried first; the next one is used when it fails or returns no hits.
 */
export function providersForCountry(country: string | null | undefined): ProviderId[] {
  switch ((country ?? '').trim().toUpperCase()) {
    case 'US':
      return ['usda', 'off'];
    case 'CA':
      return ['cnf', 'off'];
    case 'GB':
    case 'UK':
      return ['cofid', 'off'];
    case 'AU':
    case 'NZ':
      return ['afcd', 'off'];
    default:
      // Open Food Facts covers branded foods worldwide; USDA adds generic foods.
      return ['off', 'usda'];
  }
}
