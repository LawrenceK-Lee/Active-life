// The Active Life privacy policy: the single source of truth for the in-app screen (app/privacy.tsx)
// and the published copies docs/privacy-policy.md and docs/privacy-policy.html, which are generated
// from it (privacyPolicyMarkdown / privacyPolicyHtml). privacyPolicy.test.ts fails when they drift.
// Plain text only (no inline markup), so all three show exactly the same words.
// Bracketed placeholders are filled in by the developer before publishing.

export type PolicyBlock = { kind: 'p'; text: string } | { kind: 'list'; items: string[] };

export interface PolicySection {
  heading: string;
  blocks: PolicyBlock[];
}

export const PRIVACY_POLICY_TITLE = 'Active Life privacy policy';
export const PRIVACY_POLICY_EFFECTIVE = 'Effective date: [date]';

const p = (text: string): PolicyBlock => ({ kind: 'p', text });
const list = (...items: string[]): PolicyBlock => ({ kind: 'list', items });

export const PRIVACY_POLICY: PolicySection[] = [
  {
    heading: 'Who we are',
    blocks: [
      p(
        'Active Life is a private app for tracking your cycle, workouts and meals. It is run by [developer name]. In this policy "we" means [developer name] and "you" means the person using the app.',
      ),
      p('Questions or requests about your data: [your contact email].'),
    ],
  },
  {
    heading: 'What we collect',
    blocks: [
      p('Only what you enter or choose to save in the app:'),
      list(
        'Your email address and password (the password is stored only as a secure hash).',
        'Your username.',
        'Profile details: country, goal, activity level, diet preferences and training days, plus your height, weight, sex and birth year if you choose to add them.',
        'Cycle logs: period flow, symptoms, moods and notes for each day you log.',
        'Workouts: your routines, sessions, sets, weights and reps.',
        'Recipes you add, including ingredients, tags and any recipe photos you save.',
        'Meal plans and what you marked as eaten, skipped or added yourself.',
        'App settings such as your theme, and your partner link and sharing choices.',
      ),
      p(
        'We do not collect your location, contacts or device identifiers, and we do not track you across other apps or websites.',
      ),
    ],
  },
  {
    heading: 'Why we use it',
    blocks: [
      p(
        'To run the app’s features for you: predicting your cycle, suggesting workouts, working out nutrition, planning your meals and showing your calendar. We do not use your data for anything else.',
      ),
    ],
  },
  {
    heading: 'Where it is stored',
    blocks: [
      p(
        'Your data is stored with Supabase, our database and hosting provider, in the [Supabase region] region. Supabase processes it only on our behalf. Some settings, such as your theme and a workout in progress, are also kept on your device.',
      ),
    ],
  },
  {
    heading: 'Who can see it',
    blocks: [
      p('Only you.'),
      p(
        'If you link with a partner in the app, they can see only what you choose to share: your cycle, your recipes, or both. You can change this or unlink at any time. A partner can never edit your data.',
      ),
      p('We do not look at your data except when you ask us for help or the law requires it.'),
    ],
  },
  {
    heading: 'Third parties',
    blocks: [
      p(
        'When you look up a food, only the text you searched for is sent to USDA FoodData Central or Open Food Facts to find nutrition information. Nothing that identifies you is sent with it.',
      ),
      p(
        'When you import a recipe from a link, our server fetches that web page to read the recipe. The website sees a request from our server, not from you.',
      ),
      p(
        'Some lookups can use AI: reading a recipe page that has no standard recipe data, or finding nutrition for a restaurant meal. When they do, only the page text or the meal you searched for is sent to Anthropic (the maker of Claude) to process. Nothing that identifies you is sent with it, and Anthropic does not use it to train its models.',
      ),
      p(
        'There are no adverts and no analytics in Active Life. We do not sell your data, and we do not share it with anyone for marketing.',
      ),
    ],
  },
  {
    heading: 'Photos',
    blocks: [
      p(
        'When you import a recipe from a photo, the text is read on your device. The photo is not uploaded unless you save it as the recipe’s photo.',
      ),
    ],
  },
  {
    heading: 'Keeping and deleting your data',
    blocks: [
      p('We keep your data for as long as you have an account.'),
      p(
        'You can delete your account at any time in Settings, under Account, Delete account. This immediately and permanently deletes your profile, cycle logs, workouts and routines, recipes and photos, meal plans and partner link. It cannot be undone.',
      ),
      p('You can also email [your contact email] and we will delete your account for you.'),
    ],
  },
  {
    heading: 'Security',
    blocks: [
      p(
        'Your data is encrypted in transit between the app and our servers. Row-level access rules in the database mean each account can reach only its own data, plus anything a linked partner has chosen to share with it.',
      ),
    ],
  },
  {
    heading: 'Children',
    blocks: [
      p('Active Life is not for children under 13, and we do not knowingly collect their data.'),
    ],
  },
  {
    heading: 'Health information',
    blocks: [
      p(
        'Cycle predictions, training suggestions and nutrition targets are estimates. They are not medical advice and must not be used as contraception. Speak to a health professional about any health concerns.',
      ),
    ],
  },
  {
    heading: 'Changes to this policy',
    blocks: [
      p(
        'If we change this policy, we will update it here and change the effective date. If the changes are significant, we will tell you in the app.',
      ),
    ],
  },
];

// ---------------------------------------------------------------------------
// Published copies
// ---------------------------------------------------------------------------

/** docs/privacy-policy.md */
export function privacyPolicyMarkdown(): string {
  const out = [`# ${PRIVACY_POLICY_TITLE}`, '', PRIVACY_POLICY_EFFECTIVE, ''];
  for (const section of PRIVACY_POLICY) {
    out.push(`## ${section.heading}`, '');
    for (const block of section.blocks) {
      if (block.kind === 'p') out.push(block.text, '');
      else out.push(...block.items.map((item) => `- ${item}`), '');
    }
  }
  return out.join('\n');
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** docs/privacy-policy.html: standalone, inline CSS, no external assets. */
export function privacyPolicyHtml(): string {
  const body: string[] = [];
  for (const section of PRIVACY_POLICY) {
    body.push(`    <h2>${escapeHtml(section.heading)}</h2>`);
    for (const block of section.blocks) {
      if (block.kind === 'p') body.push(`    <p>${escapeHtml(block.text)}</p>`);
      else {
        body.push('    <ul>');
        for (const item of block.items) body.push(`      <li>${escapeHtml(item)}</li>`);
        body.push('    </ul>');
      }
    }
  }
  return [
    '<!DOCTYPE html>',
    '<html lang="en-GB">',
    '<head>',
    '  <meta charset="utf-8">',
    '  <meta name="viewport" content="width=device-width, initial-scale=1">',
    `  <title>${escapeHtml(PRIVACY_POLICY_TITLE)}</title>`,
    // Sage palette colours (src/theme/palettes.ts), light and dark.
    '  <style>',
    '    :root { color-scheme: light dark; }',
    '    body { margin: 0; font: 16px/1.6 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; color: #2F2A25; background: #F6F3EE; }',
    '    main { max-width: 680px; margin: 0 auto; padding: 32px 20px 48px; }',
    '    h1 { font-size: 28px; line-height: 1.25; margin: 0 0 4px; }',
    '    h2 { font-size: 19px; margin: 32px 0 8px; }',
    '    p, ul { margin: 0 0 12px; }',
    '    ul { padding-left: 22px; }',
    '    li { margin-bottom: 4px; }',
    '    .effective { color: #746D63; margin-bottom: 24px; }',
    '    @media (prefers-color-scheme: dark) { body { color: #EDE8E0; background: #1C1F1B; } .effective { color: #A39B90; } }',
    '  </style>',
    '</head>',
    '<body>',
    '  <main>',
    `    <h1>${escapeHtml(PRIVACY_POLICY_TITLE)}</h1>`,
    `    <p class="effective">${escapeHtml(PRIVACY_POLICY_EFFECTIVE)}</p>`,
    ...body,
    '  </main>',
    '</body>',
    '</html>',
    '',
  ].join('\n');
}
