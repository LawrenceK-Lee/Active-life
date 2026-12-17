// docs/privacy-policy.md and docs/privacy-policy.html are generated from src/domain/privacyPolicy.ts.
// After editing the policy, regenerate them (bash):  UPDATE_PRIVACY_POLICY=1 npx jest privacyPolicy
//                                    (PowerShell):  $env:UPDATE_PRIVACY_POLICY=1; npx jest privacyPolicy
import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';

import {
  PRIVACY_POLICY,
  PRIVACY_POLICY_EFFECTIVE,
  privacyPolicyHtml,
  privacyPolicyMarkdown,
} from './privacyPolicy';

const DOCS = join(__dirname, '..', '..', 'docs');
const FILES = [
  { file: 'privacy-policy.md', render: privacyPolicyMarkdown },
  { file: 'privacy-policy.html', render: privacyPolicyHtml },
];

// Normalise line endings so a CRLF checkout still compares equal.
const read = (file: string) => readFileSync(join(DOCS, file), 'utf8').replace(/\r\n/g, '\n');

describe('privacy policy', () => {
  if (process.env.UPDATE_PRIVACY_POLICY) {
    it('regenerates the docs copies', () => {
      for (const { file, render } of FILES) writeFileSync(join(DOCS, file), render());
    });
  }

  it.each(FILES)('$file matches src/domain/privacyPolicy.ts', ({ file, render }) => {
    expect(read(file)).toBe(render());
  });

  it('keeps the placeholders the developer fills in before publishing', () => {
    const text = privacyPolicyMarkdown();
    for (const placeholder of [
      '[developer name]',
      '[your contact email]',
      '[Supabase region]',
      '[date]',
    ]) {
      expect(text).toContain(placeholder);
    }
    expect(PRIVACY_POLICY_EFFECTIVE).toContain('[date]');
  });

  it('covers the required topics', () => {
    const headings = PRIVACY_POLICY.map((s) => s.heading);
    expect(headings).toEqual(
      expect.arrayContaining([
        'Who we are',
        'What we collect',
        'Why we use it',
        'Where it is stored',
        'Who can see it',
        'Third parties',
        'Photos',
        'Keeping and deleting your data',
        'Security',
        'Children',
        'Health information',
        'Changes to this policy',
      ]),
    );
  });

  it('escapes HTML and loads nothing external', () => {
    const html = privacyPolicyHtml();
    expect(html).not.toMatch(/<(script|link|img|iframe)\b/i);
    expect(html).not.toMatch(/https?:\/\//);
    expect(html).toContain('&quot;we&quot;');
  });
});
