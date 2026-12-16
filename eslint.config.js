// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const prettierConfig = require('eslint-config-prettier/flat');

module.exports = defineConfig([
  expoConfig,
  prettierConfig,
  {
    // Deno entrypoints (Deno globals, npm: imports). supabase/functions/_shared stays linted.
    ignores: ['dist/*', '.expo/*', 'coverage/*', 'supabase/functions/**/index.ts'],
  },
]);
