import { CORE_SLUGS } from '@/domain/training';

import guides from '../../supabase/seed/form_guides.json';

type Guide = { form_cues: string[]; common_mistakes: string[] };
const GUIDES = guides as Record<string, Guide>;

describe('exercise form guides', () => {
  it('covers every core catalog slug', () => {
    const missing = CORE_SLUGS.filter((slug) => !(slug in GUIDES));
    expect(missing).toEqual([]);
  });

  it.each(Object.entries(GUIDES))('%s has bullets within range', (_slug, guide) => {
    expect(guide.form_cues.length).toBeGreaterThanOrEqual(3);
    expect(guide.form_cues.length).toBeLessThanOrEqual(5);
    expect(guide.common_mistakes.length).toBeGreaterThanOrEqual(2);
    expect(guide.common_mistakes.length).toBeLessThanOrEqual(4);
    for (const bullet of [...guide.form_cues, ...guide.common_mistakes]) {
      expect(bullet.trim()).not.toBe('');
      expect(bullet.split(/\s+/).length).toBeLessThanOrEqual(12);
    }
  });
});
