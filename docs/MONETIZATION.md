# Monetization: Active Life Pro

A recommendation, plus what is already built to support it. Nothing is locked today:
`PAYWALL_ENABLED` in `src/domain/pro.ts` is `false`, and the Edge Functions only check Pro when
the `PRO_REQUIRED_FOR_AI` secret is `true`.

## Principles

1. **Keep the daily habit free.** Logging a period, a workout or a meal is what brings people back
   every day and what they tell friends about. Locking it shrinks the audience that could upgrade.
2. **Charge where you pay.** Features that cost you money per use (Claude calls, licensed 3D art)
   are the easiest to justify behind a subscription, and the paywall protects your bill.
3. **Never paywall health basics.** Cycle predictions and the period calendar stay free. Charging
   for them reads badly and invites bad reviews.
4. **Partner features grow the app.** Every partner link brings in a second user, so linking stays
   free; a two-person plan is the upsell.

## Recommended split

| Area | Free | Pro |
|---|---|---|
| Cycle | Tracking, predictions, calendar, log sheet | Trends over many cycles, phase-vs-training insights, PDF/CSV export for a doctor |
| Train | Library, routines (up to 3 custom), live session, rest timer, history | **3D exercise animations**, unlimited routines, progress charts (1RM estimates, volume), cycle-phase training suggestions for the whole week |
| Eat | Recipes typed by hand, link import from sites with structured data (costs nothing), today's suggestions, custom entry with typed calories, food-database lookup | **Photo recipe import** (read on the phone, costs nothing to run), AI import for sites without structured data and **"Search the web" for restaurant meals** (only if you add an AI key), "Suggest my week", grocery list (future) |
| Partner | Link, share cycle/recipes | Shared meal plan and grocery list; one Pro subscription covers both partners |
| Look | Earthy themes (Sage, Clay, Moss) | Warm and cool themes (Coral, Rose, Honey, Ocean, Lagoon, Lavender) as a small extra |

The strongest paid hooks, in order: photo recipe import, 3D animations, week planning, insights
(plus restaurant web lookup if you ever add an AI key). Themes alone won't sell a subscription but make a nice bonus.

## Pricing (starting point to test)

- Monthly about $4.99–6.99, yearly about $34.99–44.99 (shown as "save 40%"), 7-day free trial on
  the yearly plan.
- A **Couples** plan (both linked partners get Pro) at about 1.5× the single price.
- Apple and Google take 15% under their small-business programmes (30% otherwise).
- Photo import runs on the phone and costs you nothing per use.
- Only if you add an AI key: cost per AI use (Claude Opus 5.5 at $4 / $20 per million input/output
  tokens): page import is a few cents; a restaurant web lookup is more, because search results are read as input
  and web search has its own per-search fee. Check real numbers in the Claude Console after a week
  of use. If it's too expensive, a cheaper model is a one-line change in
  `supabase/functions/_shared/deno/claude.ts` (your call: it trades some accuracy).
- Free users who hit an AI feature: offer 3 free uses a month before the paywall, so they see the
  value. (Not built yet: it needs a usage counter table.)

## Giving people full access (built)

Pro is any live row in `public.entitlements`. Three ways to get one:

| Source | Who creates it | How |
|---|---|---|
| `comp` | You | SQL editor (Dashboard → SQL) or the service role |
| `code` | The user, with a code you gave them | Settings → Active Life Pro → Redeem (web app only, see store rules below) |
| `store` | Store billing webhook | Not built yet (RevenueCat, below) |

**Grant by username** (works on every platform, nothing for the person to do):

```sql
-- No end date
select public.grant_comp_access('sam.cooks', null, 'family');
-- 90 days
select public.grant_comp_access('alex_lifts', 90, 'beta tester');
-- Take complimentary access away again (paid subscriptions are untouched)
select public.revoke_comp_access('alex_lifts');
-- Who has access
select p.username, e.source, e.note, e.expires_at, e.revoked_at
from public.entitlements e join public.profiles p on p.id = e.user_id
order by e.created_at desc;
```

**Access codes** (hand one code to a group):

```sql
-- 20 people, 1 year each, code stops working end of 2027
insert into public.access_codes (code, note, max_uses, grant_days, expires_at)
values ('GYM-CREW-7Q4K2', 'gym friends', 20, 365, '2027-12-31');
-- See how many were used
select code, uses, max_uses, expires_at from public.access_codes;
```

Use long random codes (10+ characters): anyone holding the code can redeem it. These functions
can't be called from the app: only you (SQL editor) or the service role can grant or revoke.

## Store rules to respect

- **In-app unlock codes.** Apple's App Review Guideline 3.1.1 doesn't allow apps to unlock
  features with their own codes or keys; Google Play requires Play Billing for digital goods.
  So the Redeem field is shown in the **web** app only. For codes inside the iOS/Android apps,
  use the stores' own **offer codes** / **promo codes** through RevenueCat.
- Granting complimentary access by username from your back end (friends, testers, reviewers) is
  the usual way to handle staff and press accounts; keep it to people you know rather than a
  public promotion.
- Digital features bought inside the app must use In-App Purchase / Play Billing.

## Turning the paywall on (when ready)

1. Add [RevenueCat](https://www.revenuecat.com/) (`react-native-purchases`, needs an EAS dev
   build), create the products in App Store Connect and Play Console, and an entitlement `pro`.
2. Add an Edge Function for RevenueCat's webhook that upserts `source = 'store'` rows in
   `public.entitlements` with the subscription's expiry (service role).
3. Build the paywall screen, then set `PAYWALL_ENABLED = true` and wrap Pro features with
   `canUse(feature, status)` (`useProStatus()` gives the status).
4. Set the function secret: `npx supabase secrets set PRO_REQUIRED_FOR_AI=true`, so the AI
   endpoints also refuse free users (HTTP 402, `code: 'pro_required'`).
