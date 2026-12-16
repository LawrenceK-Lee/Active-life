#!/usr/bin/env node
// Imports the Canadian Nutrient File 2026 (Health Canada, Open Government Licence – Canada) into
// foods_cache as provider "cnf" (CA). The CNF API (food-nutrition.canada.ca) has no search and
// serves the 2015 edition, so the 2026 relational CSVs are imported instead.
// Usage: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/import-foods-cnf.mjs [--refresh] [--dry-run]
import fs from 'node:fs';

import { normaliseCnfTables } from '../supabase/functions/_shared/nutrition/cnf.ts';
import { iterateCsvRecords } from '../supabase/functions/_shared/nutrition/csv.ts';
import { download, parseArgs, upsertFoods } from './lib/foods-import.mjs';

// https://open.canada.ca/data/en/dataset/1b6139bd-ed7e-4043-bc28-ff00e10f3109
const DATASET = 'https://open.canada.ca/data/dataset/1b6139bd-ed7e-4043-bc28-ff00e10f3109/resource';
const FILES = {
  foods: `${DATASET}/e1ffee62-58cb-4e3e-b359-115c658388ad/download/food_name.csv`,
  nutrientAmounts: `${DATASET}/0ff718fc-1133-4154-80c5-3d619e6c63be/download/nutrient_amount.csv`,
  measureWeights: `${DATASET}/bb76d816-3ac0-4749-8c4b-f0dbfd0fac76/download/measure_weight_conversion.csv`,
  measureNames: `${DATASET}/104adbc9-f4cc-40b1-9aaa-08290648e24b/download/measure_name.csv`,
};

const args = parseArgs();
console.log('Canadian Nutrient File 2026 → foods_cache');
const texts = {};
for (const [key, url] of Object.entries(FILES)) {
  const file = await download(url, 'cnf', url.split('/').pop(), args);
  texts[key] = fs.readFileSync(file, 'utf8');
}

// Each table is read once, so stream the CSV rows instead of materialising ~570k objects.
let foodRows = 0;
function* countFoods(rows) {
  for (const row of rows) {
    foodRows++;
    yield row;
  }
}
const foods = normaliseCnfTables({
  foods: countFoods(iterateCsvRecords(texts.foods)),
  nutrientAmounts: iterateCsvRecords(texts.nutrientAmounts),
  measureWeights: iterateCsvRecords(texts.measureWeights),
  measureNames: iterateCsvRecords(texts.measureNames),
});
await upsertFoods('cnf', foods, { dryRun: args.dryRun, parsed: foodRows });
