#!/usr/bin/env node
// Imports AFCD Release 3 (Australian Food Composition Database, © Food Standards Australia New
// Zealand, CC BY 4.0) into foods_cache as provider "afcd" (used for AU and NZ).
// Usage: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/import-foods-afcd.mjs [--refresh] [--dry-run]
import readXlsxFile from 'read-excel-file/node';

import {
  AFCD_DETAILS_SHEET,
  AFCD_PROFILES_SHEET,
  afcdRecordsFromSheets,
  normaliseAfcd,
} from '../supabase/functions/_shared/nutrition/afcd.ts';
import { download, parseArgs, upsertFoods } from './lib/foods-import.mjs';

// https://www.foodstandards.gov.au/science-data/food-nutrient-databases/afcd/data-files
const BASE = 'https://www.foodstandards.gov.au/sites/default/files/2025-12';
const PROFILES_URL = `${BASE}/AFCD%20Release%203%20-%20Nutrient%20profiles.xlsx`;
const DETAILS_URL = `${BASE}/AFCD%20Release%203%20-%20Food%20Details.xlsx`;

async function sheetRows(file, name) {
  const sheet = (await readXlsxFile(file)).find((s) => s.sheet === name);
  if (!sheet) throw new Error(`AFCD: sheet "${name}" not found in ${file}`);
  return sheet.data;
}

const args = parseArgs();
console.log('AFCD Release 3 → foods_cache');
const profilesFile = await download(PROFILES_URL, 'afcd', 'AFCD_R3_Nutrient_profiles.xlsx', args);
const detailsFile = await download(DETAILS_URL, 'afcd', 'AFCD_R3_Food_details.xlsx', args);

const records = afcdRecordsFromSheets(
  await sheetRows(profilesFile, AFCD_PROFILES_SHEET),
  await sheetRows(detailsFile, AFCD_DETAILS_SHEET),
);
const foods = records.map(normaliseAfcd);
await upsertFoods('afcd', foods, { dryRun: args.dryRun, parsed: records.length });
