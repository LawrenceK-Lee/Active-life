# Nutrition data sources

Checked on 2026-12-16. Every provider is normalised to **nutrients per 100 g** plus **portions
in grams** by the pure modules in `supabase/functions/_shared/nutrition/` (one file per provider).
The attribution strings are in `ATTRIBUTION` in `_shared/nutrition/providers.ts`, and every
`FoodDetail` carries the one for its provider. Show it in the app wherever the data appears.

| Provider | Countries | Access | Licence | Redistribute in repo? |
|---|---|---|---|---|
| USDA FoodData Central (`usda`) | US, fallback for others | Live REST API, key needed | Public domain (CC0 1.0) | Yes, but nothing to commit: fetched live |
| Canadian Nutrient File 2026 (`cnf`) | CA | Bulk CSV, imported by `scripts/import-foods-cnf.mjs` | Open Government Licence – Canada | Yes, with attribution. **Not committed** (21 MB); downloaded at setup |
| CoFID 2021 (`cofid`) | GB | Bulk xlsx, imported by `scripts/import-foods-cofid.mjs` | Open Government Licence v3.0 | Yes, with attribution. **Not committed**; downloaded at setup |
| AFCD Release 3 (`afcd`) | AU, NZ | Bulk xlsx, imported by `scripts/import-foods-afcd.mjs` | CC BY 4.0 (FSANZ site licence) | Probably yes, with attribution (see note). **Not committed**; downloaded at setup |
| Open Food Facts (`off`) | first choice for countries not listed above; fallback for all | Live REST API, no key | ODbL (database), DbCL (contents) | Share-alike applies to a derived database. **Not committed**; fetched live |

Setup:

- USDA key: run `npx supabase secrets set USDA_API_KEY=…` for the hosted project. Locally, put
  `USDA_API_KEY=…` in `supabase/functions/.env` (gitignored); `npx supabase functions serve`
  loads it.
- Bulk data: run the import scripts (see "Foods" in `scripts/README.md`). If they have not been
  run, GB, AU, NZ and CA searches fall through to Open Food Facts.

No dataset files are committed. `data/raw/` is gitignored, and the import scripts download into it.
The only data in the repo are the small test fixtures in `_shared/nutrition/__tests__/fixtures/`.
These are a few foods per source, trimmed from real responses or rows. That is an insubstantial
extract under each licence, and the attributions below cover it.

## USDA FoodData Central

- Docs: https://fdc.nal.usda.gov/api-guide/
- Endpoints: `GET https://api.nal.usda.gov/fdc/v1/foods/search?query=…&dataType=…&pageSize=…&api_key=…`
  and `GET https://api.nal.usda.gov/fdc/v1/food/{fdcId}?api_key=…`.
- We search the generic data types `Foundation`, `SR Legacy` and `Survey (FNDDS)`. Search results
  already include per-100 g nutrients and household measures (`foodMeasures`). `/food/{id}` adds
  `foodPortions`.
- Key: Edge Function secret `USDA_API_KEY` (free from https://fdc.nal.usda.gov/api-key-signup).
  Without it the function uses `DEMO_KEY`. DEMO_KEY is meant for trying the API only: the docs say
  30 requests per hour and 50 per day per IP, and on 2026-12-16 the API reported a limit of 10 and
  sent `Retry-After: 43050` (12 h) once that was used. A personal key allows 1,000 requests per hour.
- Licence: public domain, published under CC0 1.0. USDA asks to be credited as the source.
- Attribution: "U.S. Department of Agriculture, Agricultural Research Service. FoodData Central.
  fdc.nal.usda.gov."
- Quirk: the API answers HTTP 400 to `+` in query values (e.g. `SR+Legacy`), so URLs use `%20`.

## Canadian Nutrient File (CNF) 2026, Health Canada

- Dataset: https://open.canada.ca/data/en/dataset/1b6139bd-ed7e-4043-bc28-ff00e10f3109
  (relational CSVs: `food_name.csv`, `nutrient_amount.csv`, `measure_weight_conversion.csv`,
  `measure_name.csv`, …; also as one zip).
- There is a live API (`https://food-nutrition.canada.ca/api/canadian-nutrient-file/`, with endpoints
  `food`, `nutrientamount`, `servingsize`, …). However it has **no search** (`food/` returns all
  ~5,700 foods), and it still serves the **2015** edition. So CNF is treated as a bulk source:
  `scripts/import-foods-cnf.mjs` loads the 2026 CSVs into `foods_cache`.
- Amounts are per 100 g edible portion. `Measure_Weight_Conversion` (measure type 6) gives the
  weight in grams of each household measure, e.g. "1 breast" = 272 g.
- Licence: Open Government Licence – Canada (https://open.canada.ca/en/open-government-licence-canada).
  Copying, modification and redistribution are allowed with attribution.
- Attribution: "Contains information from the Canadian Nutrient File 2026, Health Canada, licensed
  under the Open Government Licence – Canada."

## CoFID 2021 (McCance and Widdowson's Composition of Foods Integrated Dataset)

- Page: https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid
- File: `McCance_Widdowsons_Composition_of_Foods_Integrated_Dataset_2021..xlsx` (4.6 MB) on
  assets.publishing.service.gov.uk. We use sheets `1.3 Proximates`, `1.4 Inorganics`, `1.5 Vitamins`
  and the specific gravity from `1.2 Factors`.
- Values are per 100 g, except alcoholic drinks (groups `Q*`), which are per 100 ml. Those are
  converted with the specific gravity when it is given (15 of 31). `Tr` = trace (stored as 0),
  `N` = not determined (stored as null).
- No household measures: liquids that have a specific gravity get a "100 ml" portion.
- The dataset reuses code `13-669` for two foods. The second one is stored as `13-669_2`.
- Licence: Open Government Licence v3.0 (gov.uk, © Crown copyright). Redistribution is allowed with
  attribution. Quadram Institute also runs a CoFID API (`api.cofid.quadram.ac.uk`); we don't use it.
- Attribution: "Contains public sector information licensed under the Open Government Licence v3.0:
  McCance and Widdowson's The Composition of Foods Integrated Dataset 2021, Public Health England."

## AFCD Release 3 (Australian Food Composition Database, FSANZ)

- Page: https://www.foodstandards.gov.au/science-data/food-nutrient-databases/afcd/data-files
- Files: `AFCD Release 3 - Nutrient profiles.xlsx` (sheet `All solids & liquids per 100 g`) and
  `AFCD Release 3 - Food Details.xlsx` (specific gravity), under `/sites/default/files/2025-12/`.
- 1,588 foods. Energy is given **in kJ only**, so kcal = kJ ÷ 4.184 (we use energy with dietary
  fibre). No household measures: liquids with a specific gravity get a "100 ml" portion.
- NZ uses AFCD as well. The NZ FOODfiles (NZ Food Composition Database) are an alternative that
  is not imported.
- Licence: the FSANZ copyright page says site material is under Creative Commons Attribution 4.0,
  except the FSANZ logo and third-party material. The AFCD pages give no separate terms. Some AFCD
  values are borrowed from other databases (e.g. USDA), so whether those count as third-party
  material is not clear. Hence "probably yes" above. We download at setup rather than commit.
- Attribution: "Australian Food Composition Database – Release 3, © Food Standards Australia New
  Zealand, licensed under CC BY 4.0." Don't imply that FSANZ endorses the app.

## Open Food Facts

- Search: `GET https://search.openfoodfacts.org/search?q=…&page_size=…&langs=en&fields=…`
  (search-a-licious). The legacy `/cgi/search.pl` and `/api/v2/search` now answer with a "Page
  accessible to users with an Open Food Facts account" page for anonymous clients.
- Product: `GET https://world.openfoodfacts.org/api/v2/product/{barcode}?fields=…`. Ask for
  `quantity` as well: without it, the API omits `product_quantity` when `nutriments` is requested.
- Values used: `<nutrient>_100g` (grams, kcal or kJ per 100 g; per 100 ml for drinks). Minerals and
  vitamin C are converted g → mg, sodium is derived from salt ÷ 2.5 when missing, and `*_prepared_*`
  values are ignored. Portions come from `serving_quantity`/`serving_size` and `product_quantity`.
- Requests send `User-Agent: ActiveLife/0.1 (personal app)`. OFF asks for `AppName/Version (contact)`;
  we leave out contact details on purpose.
- Rate limits (per IP): product reads 15/min, search 10/min. OFF says not to use search for
  search-as-you-type, so the app hook debounces (350 ms), caches results for 5 minutes, and only
  searches from 2 characters.
- Licence: Open Database License (ODbL) for the database, Database Contents License for the
  contents, CC BY-SA for images (not used). Caching products in `foods_cache` makes that table a
  derived database: if it is ever published, the OFF part must stay under ODbL.
- Attribution: "Open Food Facts (openfoodfacts.org), available under the Open Database Licence
  (ODbL)."
