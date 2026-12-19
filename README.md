# Active Life

Training, meals and cycle tracking in one app. Expo (React Native) + Supabase. Agent and dev notes: `CLAUDE.md`.

## Web version for testers

The web build is a single-page app that testers can open in a phone browser and add to their home screen.

**Build and deploy**

```sh
npx expo export --platform web   # writes dist/ (uses the Supabase URL/key in .env)
npx eas-cli deploy               # preview URL on EAS Hosting
npx eas-cli deploy --prod        # production URL
```

Check `.env` points at the hosted Supabase project before exporting: the URL and anon key are baked into the bundle.

**What's different on web**

- No photo recipe import (needs the phone's text recogniser); importing from a link works.
- No rest-timer notifications or haptics. The screen stays on during a workout where the browser supports the Wake Lock API.
- Recipe photos are picked with the browser's file picker. Partner invite codes are copied with the browser clipboard.
- No offline mode: the app needs a connection (there is no service worker).

**Add to Home Screen** (opens full screen, like an app)

- iPhone/iPad (Safari): Share button → *Add to Home Screen* → *Add*.
- Android (Chrome): ⋮ menu → *Add to Home screen* (or *Install app*) → *Add*.
