# Active Life

Expo (React Native, TS strict, expo-router) + NativeWind v4 + TanStack Query + Zustand + Supabase.

## Commands
- `npm start` — Expo dev server (`npx expo start --web` for a quick browser check)
- `npm run typecheck` · `npm run lint` · `npm test`
- `npx supabase start` · `npx supabase db reset` (applies migrations + seed) · `npx supabase test db` (needs Docker)
- `npx supabase gen types typescript --local > src/data/database.types.ts` after any migration

## Conventions
- `src/domain/**` is pure TS: no React, no Supabase, no Date.now() (pass `today` in). Every engine change needs unit tests.
- Screens in `app/` stay thin: data via hooks in `src/data`, logic in `src/domain`.
- Colours only via theme tokens (`bg-surface`, `text-primary` …). Never hex in components.
- Schema changes = new migration file. Never edit an applied migration. Every user table needs RLS.
- Partners get read-only access, gated by share flags. Never add partner write paths.
- Secrets (USDA key etc.) live in Edge Function secrets, never in `EXPO_PUBLIC_*`.
- Add or move a file → update `filemap.md`.

## Docs
- Spec: `docs/SPEC.md` · Tasks: `docs/PLAN.md` · Mockups: `docs/design/mockups.html` · Index: `filemap.md`
