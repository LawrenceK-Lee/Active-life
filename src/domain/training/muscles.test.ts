import {
  BODY_SLUGS,
  DATASET_MUSCLES,
  MUSCLE_LABELS,
  MUSCLE_TO_BODY_SLUGS,
  bodyFigureFor,
  isDatasetMuscle,
} from './muscles';

describe('muscle mapping', () => {
  it('maps every dataset muscle to at least one body slug', () => {
    for (const m of DATASET_MUSCLES) {
      expect(MUSCLE_TO_BODY_SLUGS[m].length).toBeGreaterThan(0);
    }
    expect(Object.keys(MUSCLE_TO_BODY_SLUGS).sort()).toEqual([...DATASET_MUSCLES].sort());
  });

  it('only uses slugs the highlighter knows', () => {
    const known = new Set<string>(BODY_SLUGS);
    for (const slugs of Object.values(MUSCLE_TO_BODY_SLUGS)) {
      for (const s of slugs) expect(known.has(s)).toBe(true);
    }
  });

  it('labels every dataset muscle', () => {
    for (const m of DATASET_MUSCLES) expect(MUSCLE_LABELS[m].length).toBeGreaterThan(0);
    expect(MUSCLE_LABELS['lower back']).toBe('Lower back');
  });

  it('has no duplicate entries', () => {
    expect(new Set(DATASET_MUSCLES).size).toBe(DATASET_MUSCLES.length);
    expect(new Set(BODY_SLUGS).size).toBe(BODY_SLUGS.length);
  });

  it('recognises dataset muscle names', () => {
    expect(isDatasetMuscle('middle back')).toBe(true);
    expect(isDatasetMuscle('deltoids')).toBe(false);
  });
});

describe('bodyFigureFor', () => {
  it('uses the profile sex when set', () => {
    expect(bodyFigureFor('female', false)).toBe('female');
    expect(bodyFigureFor('male', true)).toBe('male');
  });
  it('falls back to female when cycle tracking is on', () => {
    expect(bodyFigureFor(null, true)).toBe('female');
  });
  it('falls back to male otherwise', () => {
    expect(bodyFigureFor(null, false)).toBe('male');
  });
});
