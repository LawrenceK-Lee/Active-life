#!/usr/bin/env node
// Imports CoFID 2021 (McCance and Widdowson's Composition of Foods Integrated Dataset, Public
// Health England, Open Government Licence v3.0) into foods_cache as provider "cofid" (GB).
// Usage: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/import-foods-cofid.mjs [--refresh] [--dry-run]
import readXlsxFile from 'read-excel-file/node';

import {
  COFID_FACTORS_SHEET,
  COFID_NUTRIENT_SHEETS,
  cofidRecordsFromSheets,
  normaliseCofid,
} from '../supabase/functions/_shared/nutrition/cofid.ts';
import { download, parseArgs, upsertFoods } from './lib/foods-import.mjs';

// https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid
const URL =
  'https://assets.publishing.service.gov.uk/media/60538b91e90e07527df82ae4/McCance_Widdowsons_Composition_of_Foods_Integrated_Dataset_2021..xlsx';

const args = parseArgs();
console.log('CoFID 2021 → foods_cache');
const file = await download(URL, 'cofid', 'CoFID_2021.xlsx', args);

const wanted = new Set([COFID_FACTORS_SHEET, ...COFID_NUTRIENT_SHEETS]);
const sheets = (await readXlsxFile(file))
  .filter((s) => wanted.has(s.sheet))
  .map((s) => ({ name: s.sheet, rows: s.data }));

const records = cofidRecordsFromSheets(sheets);
const foods = records.map(normaliseCofid);
await upsertFoods('cofid', foods, { dryRun: args.dryRun, parsed: records.length });
