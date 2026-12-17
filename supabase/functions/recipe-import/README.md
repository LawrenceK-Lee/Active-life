# recipe-import and meal-lookup: setup

The app needs no AI key. Photos are read on the phone (`src/data/recipePhoto.ts`), links with
schema.org data and the food-database meal lookup work as they are. Deploy with step 3 only.

An AI key is optional. It adds Claude reading pages without structured data and the restaurant web
lookup (set `EXPO_PUBLIC_AI_LOOKUPS=true` in the app build to show "Search the web"). The function's
`photo` action also uses it, but the app no longer calls it.

1. Create an API key in the Claude Console (console.anthropic.com → API keys).
2. Store it as an Edge Function secret (never in `EXPO_PUBLIC_*` or the app):
   ```bash
   npx supabase secrets set ANTHROPIC_API_KEY=…
   ```
   Locally, put `ANTHROPIC_API_KEY=…` in `supabase/functions/.env` (gitignored) and run
   `npx supabase functions serve`.
3. Deploy:
   ```bash
   npx supabase functions deploy recipe-import meal-lookup
   ```
4. Optional, once the paywall is live: `npx supabase secrets set PRO_REQUIRED_FOR_AI=true`
   (see docs/MONETIZATION.md).

Without the key, link import from sites with schema.org data and the food-database meal lookup
still work; pages without schema.org data answer "No recipe found on that page", and the meal web
search answers "AI lookups are not set up on this server."

Type-check the Deno code with `deno check supabase/functions/recipe-import/index.ts
supabase/functions/meal-lookup/index.ts` (ESLint and tsc skip it).

Model: `claude-opus-5-5` with the server-side refusal fallback, set in
`supabase/functions/_shared/deno/claude.ts`. Reported costs and usage are in the Claude Console.
