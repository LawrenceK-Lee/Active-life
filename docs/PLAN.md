# Active Life — Implementation Plan (v1)

Status key: `[ ]` todo · `[~]` in progress · `[x]` accepted. Each task is verified with `npm run typecheck && npm run lint && npm test` plus the specific check listed. The spec is in [SPEC.md](SPEC.md).

| # | Task | Tier | After | Status |
|---|------|------|-------|--------|
| 1 | Scaffold Expo project | medium | – | [x] |
| 2 | Theme system | medium | 1 | [x] |
| 3 | Supabase schema and RLS | careful | 1 | [x] |
| 4 | Auth username onboarding | medium | 2,3 | [x] (OTP email template pending) |
| 5 | Cycle engine | careful | 1 | [x] |
| 6 | Cycle UI | medium | 4,5 | [x] |
| 7 | Exercise seed import | medium | 3 | [x] |
| 8 | Exercise form guides | medium | 7 | [x] |
| 9 | Training engine | careful | 5,7 | [x] |
| 10 | Train UI | careful | 4,9 | [x] |
| 11 | Nutrition providers | heavy | 3 | [x] (USDA needs a real API key; DEMO_KEY rate-limited) |
| 12 | Recipes feature | medium | 4,11 | [x] |
| 13 | Nutrition engine | careful | 5,9,12 | [x] |
| 14 | Eat UI | medium | 13 | [x] |
| 15 | Partner linking | medium | 6,12 | [x] |
| 16 | Today and Calendar | medium | 10,14 | [x] |
| 18 | Tab bar icons fix | light | 6 | [x] |
| 17 | GitHub remote push | light | 1 | [x] CI green (manual sha256 checkout) |
| 19 | Settings gear on every tab | light | 16 | [x] |
| 20 | Warm and cool themes | light | 2 | [x] |
| 21 | Recipe import (link, photo) | medium | 12 | [~] code + tests done; photos read on the phone (no AI key); needs a new native build and a device test |
| 22 | Eaten-out meal lookup | medium | 14 | [~] code + tests done; food databases only (web search off without an AI key); needs a device test |
| 23 | 3D exercise illustrations | medium | 10 | [~] schema, app and upload script done; needs licensed 3D artwork |
| 24 | Pro entitlements + complimentary access | medium | 3 | [~] DB, RLS, codes, Settings card done; store billing (RevenueCat) not started |

## Briefs

**1. Scaffold Expo project.** Create an Expo app (latest stable SDK, TypeScript strict, expo-router with a tabs template) in the repo root. Add NativeWind v4, TanStack Query, Zustand, zod, @supabase/supabase-js (+ AsyncStorage session), ESLint (expo) + Prettier, and jest-expo + RNTL. Add the scripts `typecheck`, `lint`, `test`, `start`. Create the folder skeleton from SPEC §4 with placeholder tab screens (Today, Cycle, Train, Eat, Calendar). Run `supabase init`. Add `.env.example` (EXPO_PUBLIC_SUPABASE_URL / ANON_KEY) and `.github/workflows/ci.yml` (npm ci, typecheck, lint, test on push/PR). *Verify:* all three scripts pass and `npx expo start --web` renders the tabs.

**2. Theme system.** `src/theme/`: palettes from SPEC §8 (Sage/Clay/Moss × light/dark), tokens as NativeWind CSS variables, a `ThemeProvider` with runtime switching persisted locally (and to profile.theme_id once auth exists), and system/light/dark mode. Build the primitives in `src/ui/`: Screen, Card, Text variants, Button (pill), Chip, Toggle, Input. Settings screen with a palette picker (swatches) and mode selector. *Verify:* unit test that every palette defines every token, and a contrast test (≥4.5:1 for text on bg/surface, primary-contrast on primary).

**3. Supabase schema and RLS.** Write migrations for every table in SPEC §5, plus RLS policies, the `username_available` RPC, a username format check, the partner-link uniqueness rules, and the `day_log` view. Seed the preset tags. Write SQL tests in `supabase/tests/` showing owner CRUD; partner SELECT only when the share flag is on; partner can never write; strangers see nothing. Generate TS types into `src/data/database.types.ts`. *Verify:* `supabase db reset` + tests pass.

**4. Auth username onboarding.** Email sign-in/up (password + magic link). Route guard: no session → (auth); session without a username → create-username; no onboarding → (onboarding). The create-username screen validates 3–20 chars `a-z0-9_.`, checks availability live (debounced RPC) and can't be skipped. Onboarding steps follow SPEC §9.1, with the cycle disclaimer. *Verify:* tests for the guard logic and the username validator.

**5. Cycle engine.** `src/domain/cycle` per SPEC §6. *Verify:* tests for defaults/learning, regular, irregular (SD > 7), single cycle, an ongoing period, and the phase at boundaries.

**6. Cycle UI.** Cycle tab: phase ring (day X of ~Y, phase name, next-period countdown), a month strip of logged days and predictions, and a log sheet (flow, symptom chips, mood chips, notes) for any date. Disclaimer line. Implement the cycle toggle per SPEC §9a: `useCycleEnabled()`, a Settings switch, the Cycle tab hidden when off, and data kept. *Verify:* a test that the tab list and Today card respond to the toggle. *Verify:* the orchestrator reviews the visuals against the mockups.

**7. Exercise seed import.** `scripts/import-exercises.ts` downloads free-exercise-db (public domain) to `data/raw/`, maps fields to the `exercises` table, uploads start/end images to the Storage bucket `exercise-images`, and maps the dataset's muscle names to `react-native-body-highlighter` slugs (mapping table + test). *Verify:* the count of imported rows matches the dataset, and no muscle is left unmapped.

**8. Exercise form guides.** Write `supabase/seed/form_guides.json` for ~80 core exercises (main compounds plus everything in the suggested routines): 3–5 form cues and 2–4 common mistakes each, in our own plain-English wording. Extend the import to merge it. *Verify:* every slug matches an exercise, and the orchestrator reviews the wording.

**9. Training engine.** `src/domain/training` per SPEC §6: split generator (2–6 days), exercise selection from the library by muscle/equipment/level, phase adjustments, and muscle load. *Verify:* tests for each N, each phase, and no-cycle users.

**10. Train UI.** Library (search, filter by muscle/equipment), exercise detail (order per SPEC §10), routines (custom builder + "suggested for this week"), live session (sets table, rest timer with notification + keep-awake, survives backgrounding via Zustand persist), session heat map, history. *Verify:* the orchestrator reviews the visuals, plus a test that rest-timer state survives a remount.

**11. Nutrition providers.** Edge Function `nutrition-lookup` with a provider interface and the adapters from SPEC §7. Research the current USDA/CNF endpoints, and write import scripts for CoFID and AFCD into `foods_cache`. Normalise to nutrients per 100 g including iron. Cache results. *Verify:* adapter unit tests with recorded fixtures, and a local function run returning hits for "chicken breast" in US/GB/AU.

**12. Recipes feature.** Recipe list (filter by tags, meal type, owner Mine/Partner/Both), create/edit (ingredients with lookup + grams conversion, manual override, preset + custom tags), detail with a "Show macros" toggle, and per-serving computation in `src/domain/nutrition/macros.ts`. *Verify:* tests for macro maths and unit conversion.

**13. Nutrition engine.** `src/domain/nutrition` targets, day-plan recommender, fallback hint and re-plan, per SPEC §6. *Verify:* tests for no recipe fits (fallback), diet filtering, the menstrual iron bonus changing the pick, the season bonus by hemisphere, a skipped meal re-plan, and determinism.

**14. Eat UI.** Week planner (7 days × slots), "Suggest my day" / "Suggest my week", per-slot actions (swap, mark eaten, skip, custom entry with optional macros), daily macro progress bar, finalise day. *Verify:* the orchestrator reviews the visuals.

**15. Partner linking.** Partner screen: invite by username or a generated code, accept/decline, the share_cycle/share_recipes toggles, unlink. A partner cycle card (read-only phase + next period) on Today, hidden when `show_partner_cycle` is off; share_cycle is paused while the owner's tracking is off (SPEC §9a). *Verify:* RLS tests already cover access, so manually test two accounts.

**16. Today and Calendar.** All cycle elements are gated on `useCycleEnabled()`. Today: greeting, phase card, today's suggested workout, today's meal plan with progress, quick log. Calendar: month view with dots (workout, meals finalised, period) and day detail from `day_log`. *Verify:* the orchestrator reviews the visuals, then runs the end-to-end flow from SPEC §11.

**17. GitHub remote push.** Run `git remote add origin <url>` and `git push -u origin main`. Confirm CI is green.
