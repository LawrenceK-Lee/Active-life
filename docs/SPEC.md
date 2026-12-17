# Active Life — Specification (v1)

## 1. Goals
One private mobile app for three linked areas, each adapting to the others:
1. **Cycle tracker**: log period flow, symptoms, mood and notes; predict periods, ovulation and phase.
2. **Gym / activity tracker**: exercise library, routines, live session logging with a rest timer, muscle heat map, history. Nothing is posted anywhere.
3. **Meals & recipes**: upload recipes with tags, compute macros from ingredients, plan the week, and get recommended full days tuned to macros, diet, cycle phase, season and training load.

Plus: theme customisation, a partner link between two accounts, and a calendar of what was done each day.

## 2. Non-goals (v1)
Social/sharing feeds · exercise videos or custom animations · wearable/HealthKit sync · barcode scanning · web app · medical or contraceptive advice.

## 3. Stack
- Expo SDK (latest stable at scaffold, pinned) + React Native + **TypeScript strict** + **expo-router**
- **NativeWind v4**: theme tokens as CSS variables, switched at runtime
- **TanStack Query** (server state) · **Zustand** (local state, e.g. active workout) · **zod** (validation)
- **Supabase**: Auth (email), Postgres + RLS, Storage (exercise images), Edge Functions (Deno)
- `expo-notifications` + `expo-keep-awake` (rest timer) · `react-native-body-highlighter` (heat map) · `react-native-svg`
- Tests: **jest-expo** + React Native Testing Library; SQL/RLS tests against local Supabase
- Lint: ESLint (expo config) + Prettier · CI: GitHub Actions

## 4. Architecture
```
app/                  expo-router routes (screens only, thin)
  (auth)/             sign-in, sign-up, create-username
  (onboarding)/       cycle y/n, country, diet, goals, training days
  (tabs)/             today, cycle, train, eat, calendar
  settings/, partner/, exercise/[id], recipe/[id], workout/session
src/domain/           PURE TS (no React, no IO) + unit tests
  cycle/              predictions, phase for a date
  training/           split generator, phase-aware suggestions, muscle load
  nutrition/          macro maths, targets, day-plan recommender, fallback, re-plan
  season.ts           season from date + hemisphere
src/data/             Supabase client, typed queries, TanStack hooks
src/ui/               themed primitives + feature components
src/theme/            palettes, tokens, ThemeProvider
supabase/             migrations/, seed/, tests/, functions/nutrition-lookup
scripts/              dataset import scripts (exercises, CoFID, AFCD)
```
Rule: screens call hooks from `src/data`, and hooks call engines from `src/domain`. Engines never import React or Supabase.

## 5. Data model (Postgres, all user tables have `user_id uuid references auth.users`)
| Table | Key columns |
|---|---|
| profiles | id (=auth uid), **username citext unique** (3–20, `^[a-z0-9_.]+$`), display_name, country (ISO-2), cycle_tracking bool (default from onboarding), show_partner_cycle bool (default true), share_cycle bool (default false), share_recipes bool (default false), diet_flags text[] (vegetarian, vegan, pescatarian, gluten_free, dairy_free, nut_free, halal…), goal (lose/maintain/gain), activity_level, height_cm, weight_kg, birth_year, training_days_per_week, theme_id, theme_mode (light/dark/system), show_macros bool |
| partner_links | id, inviter_id, invitee_id (null until accepted / set when invited by username), invite_code, status (pending/active/declined/revoked), created_at, accepted_at. Max one pending-or-active link per user. Sharing is one-directional per user: each user's own `share_cycle` / `share_recipes` flags on profiles decide what *their* partner may read. |
| cycle_days | user_id, date (unique per user), flow (none/spotting/light/medium/heavy), symptoms text[], moods text[], notes |
| exercises | id, slug, name, primary_muscles text[], secondary_muscles text[], equipment, level, category, mechanic, force, instructions text[], image_start, image_end, form_cues text[], common_mistakes text[] — seeded, readable by all authed users |
| routines / routine_exercises | user_id, name, source (custom/suggested), day_label; exercise_id, order, target_sets, target_reps, rest_seconds |
| workout_sessions / workout_sets | user_id, routine_id?, started_at, finished_at, notes; session_id, exercise_id, set_index, weight_kg, reps, completed |
| foods_cache | provider, provider_food_id, country, name, nutrients jsonb per 100 g (kcal, protein, carbs, fat, fibre, iron_mg, …) |
| recipes | id, owner_id, title, servings, prep_min, cook_min, instructions text, image_url, tags text[], meal_types text[] (breakfast/lunch/dinner/snack), nutrients_per_serving jsonb (computed or overridden), manual_override bool |
| recipe_ingredients | recipe_id, food_ref (provider:id) nullable, name, qty, unit, grams, nutrients jsonb |
| tags | id, owner_id nullable (null = preset), name, kind (meal/cuisine/diet/other) |
| meal_plans / meal_plan_items | user_id, date, finalised_at; plan_id, slot (breakfast/lunch/dinner/snack), recipe_id nullable, custom_text, servings, status (planned/eaten/skipped/custom) |
| (no cycles table) | cycles are derived from cycle_days by `src/domain/cycle` |
| day_log (view) | per user per date: finished sessions, finalised plan, cycle flow — feeds Calendar |

**Preset tags**: breakfast, lunch, dinner, snack, main, side, dessert, asian, italian, mexican, mediterranean, indian, middle-eastern, high-protein, high-iron, low-carb, vegetarian, vegan, quick (<20 min), meal-prep, warming (winter), fresh (summer).

**RLS**
- The owner has full CRUD on their own rows.
- A partner with an `active` link gets **SELECT only**: on cycle_days when the owner's `share_cycle` is true **and** the owner's `cycle_tracking` is true, and on recipes/recipe_ingredients when the owner's `share_recipes` is true. A partner can never write.
- Profiles: anyone authed may check username availability via RPC `username_available(text)`. A partner may read the other's username/display_name only.
- Exercises and preset tags are readable by all authed users.

## 6. Engines (src/domain)
**Cycle.** Inputs: flow days. Cycle length is a weighted mean of the last 6 cycles (default 28), clamped 21–45. Period length is the mean of logged periods (default 5). Ovulation = next period − 14. Phases: menstrual (period days), follicular (until ovulation − 2), ovulatory (ovulation ±1), luteal (until the next period). If the cycle SD is over 7 days, mark it "irregular" and widen the prediction window. With fewer than 2 cycles logged, show "learning" and use the defaults.

**Training.**
- Users without a cycle (or who choose to) pick N days/week (2–6), giving 2 Full body ×2 · 3 Full body ×3 · 4 Upper/Lower · 5 Upper/Lower/Push/Pull/Legs · 6 PPL ×2.
- With a cycle, each day's suggestion is adjusted by phase:

  | Phase | Suggestion |
  |---|---|
  | Menstrual | lower intensity, mobility/light strength, −1 set |
  | Follicular | progressive strength, PR-friendly |
  | Ovulatory | high intensity OK, add a warm-up emphasis |
  | Luteal | moderate volume, steady-state cardio |

- Users can always pick their own workouts.
- Muscle load = Σ sets × (1.0 primary, 0.5 secondary) per muscle, normalised to 0–1 for the heat map.

**Nutrition.**
- Targets: Mifflin-St Jeor BMR × activity, adjusted for goal (±15%), +~100–200 kcal on heavy training days. Protein 1.6 g/kg (training) or 1.2 g/kg. Iron target 18 mg (cycle users) or 8 mg.
- Day-plan recommender: pick one recipe per slot from the user's (and optionally partner's) recipes.
  - Filter by diet flags and meal_type.
  - Score by macro-fit distance to the remaining targets, plus a phase bonus (menstrual: iron-rich/high-iron tag; luteal: complex carbs, magnesium-friendly tags), a season bonus (warming/fresh tags by hemisphere), a training-day bonus (protein), and a variety penalty for recipes used in the last 3 days.
  - Greedy fill, then one swap-improvement pass. Deterministic given a seed.
- Fallback: if no recipe in a slot scores above threshold, return a `FindRecipeHint` (target kcal/protein for the slot and suggested protein sources by diet: e.g. chicken, beef, salmon, tofu, lentils) shown as "Find a recipe like this".
- Re-plan: marking a slot skipped or custom (with optional macros) recomputes the remaining targets and re-suggests the later slots.

## 7. Nutrition providers (Edge Function `nutrition-lookup`)
Interface `search(query, country) → FoodHit[]`, `get(id) → nutrients per 100 g`. The country comes from the profile.

| Region | Provider | How |
|---|---|---|
| US | USDA FoodData Central | API, key stored as a function secret |
| CA | Canadian Nutrient File | API |
| GB | CoFID | imported into `foods_cache` by a script |
| AU / NZ | AFCD (FSANZ) | imported by a script |
| other | Open Food Facts | fallback |

Results are cached in foods_cache. Users can override any ingredient's nutrients or a recipe's per-serving macros.

## 7a. Recipe import and eaten-out meals
- **Recipe import** (Edge Function `recipe-import`, Eat → Recipes → Import, or the editor's "Import from link or photo"). Links: the page's schema.org/Recipe JSON-LD is read first (no AI). Photos (camera or library) are read on the phone: the OS text recogniser (Apple Vision / ML Kit, via `expo-text-extractor`, not on web) returns the text and `src/domain/nutrition/recipeText.ts` finds the title, servings, times, ingredients, method and any printed nutrition; the photo is never uploaded and no AI is used. Pages without JSON-LD are read by Claude only when the server has `ANTHROPIC_API_KEY`; otherwise they answer "No recipe found on that page". Only nutrition the source prints is taken; each ingredient line is parsed (`src/domain/nutrition/ingredientLine.ts`) and linked to the best food for the user's country, and every macro the source leaves out is calculated from those foods. The result fills the editor; nothing is saved until the user saves. URLs must be public http(s) hosts (no IPs, localhost or private names; every redirect is re-checked).
- **Eaten-out meals** (Edge Function `meal-lookup`, Eat → slot → Custom entry → "Look up nutrition"). First the food databases with a per-serving size (USDA Branded + FNDDS fast food, Open Food Facts). Only when the build sets `EXPO_PUBLIC_AI_LOOKUPS=true` (server has `ANTHROPIC_API_KEY`): if nothing is found, or the user taps "Search the web", Claude searches the web for the restaurant's published nutrition, else gives an estimate marked as such. Without it the user types the calories. Picking a result fills the fields for one serving; typing calories by hand always works.
- Secrets: `USDA_API_KEY` and, optionally, `ANTHROPIC_API_KEY` as Edge Function secrets; nothing in the app needs the AI key. `PRO_REQUIRED_FOR_AI=true` limits the AI paths to Pro users (docs/MONETIZATION.md).

## 8. Themes
Each palette has light and dark variants. Tokens: `bg, surface, surface-2, border, text, text-muted, primary, primary-contrast, accent, success, warning, danger, period, fertile`.

| Palette | Light | Dark |
|---|---|---|
| **Sage** (default) | bg #F6F3EE · surface #FFFFFF · primary #7C9A7E · accent #D08C60 · text #2F2A25 | bg #1C1F1B · surface #262A25 · primary #9DB89F · accent #E0A27A · text #EDE8E0 |
| **Clay** | bg #F7F1EA · primary #B5735A · accent #8A8F5C · text #33261F | bg #211A16 · primary #D08F75 · accent #ABB07A |
| **Moss** | bg #F2F1EC · primary #5E7153 · accent #C9A24B · text #262922 | bg #181B16 · primary #85997A · accent #DDBA6A |

Since v1.1 the picker also offers warm (**Coral**, **Rose**, **Honey**) and cool (**Ocean**, **Lagoon**, **Lavender**) palettes, each pairing its primary with a complementary accent, grouped Earthy · Warm · Cool in Settings.

Final, contrast-checked values live in `src/theme/palettes.ts` (some SPEC values were adjusted for ≥4.5:1, e.g. dark text on Sage primary). Period colour #C2665A (light) / #D9837A (dark); fertile window colour #C9A24B. All text pairs ≥ 4.5:1 contrast.

Typography: system font. Sizes 28/22/17/15/13, radius 16 for cards and 12 for inputs, spacing scale 4/8/12/16/24/32.

## 9. Key flows
1. Sign up (email + password; rules: 8+ chars, lower, upper, digit, shown as a live checklist; a 6-digit confirmation code only when the project has "Confirm email" on) → **Create username** (live availability check, cannot skip) → Onboarding (cycle y/n, country, diet, goal and body metrics, training days/week) → Today.
2. Cycle: tap today → log flow/symptoms/moods → the phase ring updates the predictions.
3. Train: Today suggests a workout → start session → log sets, rest timer auto-starts → finish → it appears on the Calendar.
4. Eat: add a recipe (ingredients looked up against the country DB) → week planner → "Suggest my day" → mark eaten/skipped/custom → finalise the day → it appears on the Calendar.
5. Partner: Settings → Partner → invite by username or share a code → the other user accepts → each toggles share_cycle / share_recipes → the Eat recipe filter shows Mine / Partner / Both.

## 9a. Cycle features toggle
Settings → **Cycle tracking** (on/off), also asked in onboarding; it can be changed at any time.
- **Off:** the Cycle tab is hidden; Today's phase card, the Calendar's period/fertile shading and the period legend are hidden; training and nutrition engines run in no-cycle mode (no phase adjustments, iron target 8 mg); no period notifications. **Logged data is kept, not deleted.** Turning it back on restores everything. If share_cycle was on, it is paused while tracking is off (the partner sees nothing new).
- Separately, Settings → Partner → **Show partner's cycle** (on/off) hides the partner's cycle card on Today, for users who don't want to see period info at all.
- Implementation: one `useCycleEnabled()` selector from the profile. Every cycle UI element and engine call is gated on it; nothing checks the raw column directly.

## 10. Design decisions
Mockups: `docs/design/mockups.html`. The approved look is recorded here after review.
- Bottom tabs: Today · Cycle · Train · Eat · Calendar. Settings is reached from the gear at the top right of every tab. With cycle tracking off, the tabs are Today · Train · Eat · Calendar.
- Cards on `surface` over `bg`, one primary action per screen, a pill-shaped primary button.
- Exercise pictures: 3D illustrations (`exercises.illustration_*`, uploaded with `scripts/upload-exercise-illustrations.mjs`) are shown instead of the dataset photos wherever an exercise has them; one file shows as a single "Movement" frame, two as Start/End, with the licence credit underneath.
- Exercise detail order: Start/End images (side by side, tap to enlarge) → description chips (muscles, equipment, level) → numbered steps → Form cues → Common mistakes → safety note → mini heat map.
- Recipe detail: hero image, tags, servings stepper, "Show macros" toggle (default from profile.show_macros) revealing kcal/P/C/F/iron per serving.
- Disclaimer on onboarding and on the Cycle screen: "Predictions are estimates and not medical or contraceptive advice."

## 11. MVP definition of done
Every flow in §9 works end-to-end on Android/iOS via Expo Go against a Supabase project. Domain engines are unit-tested (irregular cycles, no-cycle users, no recipe fits, skipped meals). RLS tests pass. CI is green. Two linked test accounts behave as in §5.
