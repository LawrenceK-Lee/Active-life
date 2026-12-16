/** @type {import('tailwindcss').Config} */

// Theme tokens are CSS variables holding space-separated RGB channels ("124 154 126"),
// set at runtime by src/theme/ThemeProvider.tsx via NativeWind's vars().
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

const TOKENS = [
  'bg',
  'surface',
  'surface-2',
  'border',
  'text',
  'text-muted',
  'primary',
  'primary-contrast',
  'accent',
  'accent-contrast',
  'success',
  'warning',
  'danger',
  'period',
  'period-contrast',
  'fertile',
];

module.exports = {
  content: ['./app/**/*.{js,jsx,ts,tsx}', './src/**/*.{js,jsx,ts,tsx}'],
  darkMode: 'class',
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: Object.fromEntries(TOKENS.map((name) => [name, token(name)])),
      borderRadius: {
        card: '16px',
        input: '12px',
        pill: '9999px',
      },
      fontSize: {
        display: ['28px', { lineHeight: '34px' }],
        title: ['22px', { lineHeight: '28px' }],
        heading: ['17px', { lineHeight: '22px' }],
        body: ['15px', { lineHeight: '20px' }],
        caption: ['13px', { lineHeight: '18px' }],
      },
    },
  },
  plugins: [],
};
