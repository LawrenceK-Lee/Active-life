// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const prettierConfig = require('eslint-config-prettier/flat');

module.exports = defineConfig([
  expoConfig,
  prettierConfig,
  {
    // Deno-only code (Deno globals, npm: imports): entrypoints and _shared/deno. The rest of
    // supabase/functions/_shared stays linted. Check Deno code with `deno check`.
    ignores: [
      'dist/*',
      '.expo/*',
      'coverage/*',
      'supabase/functions/**/index.ts',
      'supabase/functions/_shared/deno/**',
    ],
  },
]);
