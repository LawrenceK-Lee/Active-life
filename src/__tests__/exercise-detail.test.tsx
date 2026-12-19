import { render, screen } from '@testing-library/react-native';

import type { ExerciseDetail } from '@/data';
import { ThemeProvider } from '@/theme';
import { ExerciseDetailView, SAFETY_NOTE } from '@/ui/train/ExerciseDetailView';

jest.mock('@/data/bodyFigure', () => ({ useBodyFigure: () => 'male' }));

const BASE: ExerciseDetail = {
  id: 'x1',
  slug: 'barbell_squat',
  name: 'Barbell Squat',
  primaryMuscles: ['quadriceps'],
  secondaryMuscles: ['glutes', 'hamstrings'],
  equipment: 'barbell',
  level: 'beginner',
  category: 'strength',
  measure: 'reps',
  imageStart: 'barbell_squat/0.jpg',
  imageEnd: null,
  media: {
    kind: 'photo',
    frames: [
      { label: 'Start', path: 'barbell_squat/0.jpg' },
      { label: 'End', path: null },
    ],
    credit: null,
  },
  mechanic: 'compound',
  force: 'push',
  instructions: ['Set the bar on your upper back.', 'Squat down.', 'Stand up.'],
  formCues: ['Brace your core'],
  commonMistakes: ['Knees caving in'],
};

async function renderDetail(exercise: ExerciseDetail) {
  await render(
    <ThemeProvider>
      <ExerciseDetailView exercise={exercise} />
    </ThemeProvider>,
  );
}

describe('ExerciseDetailView', () => {
  it('shows a 3D illustration loop as one Movement frame with its credit', async () => {
    await renderDetail({
      ...BASE,
      media: {
        kind: '3d',
        frames: [{ label: 'Movement', path: '3d/barbell_squat.gif' }],
        credit: '3D render © Example Studio',
      },
    });
    expect(screen.getByText('Movement')).toBeTruthy();
    expect(screen.queryByText('Start')).toBeNull();
    expect(screen.getByText('3D render © Example Studio')).toBeTruthy();
    expect(screen.getByLabelText('Barbell Squat, 3D illustration, movement')).toBeTruthy();
  });

  it('shows every section in order when the data has them', async () => {
    await renderDetail(BASE);
    expect(screen.getByText('Barbell Squat')).toBeTruthy();
    expect(screen.getByText('Start')).toBeTruthy();
    expect(screen.getByText('End')).toBeTruthy();
    expect(screen.getByText('Quads')).toBeTruthy();
    expect(screen.getByText('Barbell')).toBeTruthy();
    expect(screen.getByText('Beginner')).toBeTruthy();
    expect(screen.getByText('How to do it')).toBeTruthy();
    expect(screen.getByText('2.')).toBeTruthy();
    expect(screen.getByText('Form cues')).toBeTruthy();
    expect(screen.getByText('Common mistakes')).toBeTruthy();
    expect(screen.getByText(SAFETY_NOTE)).toBeTruthy();
    // Missing end image falls back to the themed placeholder.
    expect(screen.getByLabelText('Barbell Squat, end position (no image)')).toBeTruthy();
  });

  it('hides empty form-cue and mistake sections', async () => {
    await renderDetail({ ...BASE, formCues: [], commonMistakes: [] });
    expect(screen.queryByText('Form cues')).toBeNull();
    expect(screen.queryByText('Common mistakes')).toBeNull();
    expect(screen.queryByTestId('form-cues')).toBeNull();
    expect(screen.getByText(SAFETY_NOTE)).toBeTruthy();
  });

  it('skips the image row for exercises without pictures and names the equipment', async () => {
    await renderDetail({
      ...BASE,
      slug: 'pilates_hundred',
      name: 'The Hundred',
      primaryMuscles: ['abdominals'],
      secondaryMuscles: [],
      equipment: 'mat',
      category: 'pilates',
      measure: 'time',
      imageStart: null,
      media: {
        kind: 'photo',
        frames: [
          { label: 'Start', path: null },
          { label: 'End', path: null },
        ],
        credit: null,
      },
    });
    expect(screen.queryByTestId('exercise-images')).toBeNull();
    expect(screen.queryByText('Start')).toBeNull();
    expect(screen.queryByText('No image')).toBeNull();
    expect(screen.getByText('Mat exercise')).toBeTruthy();
    expect(screen.getByText('Abs')).toBeTruthy();
  });

  it('calls body-only work without pictures "No equipment"', async () => {
    await renderDetail({
      ...BASE,
      equipment: 'body only',
      media: { kind: 'photo', frames: [{ label: 'Start', path: null }], credit: null },
    });
    expect(screen.getByText('No equipment')).toBeTruthy();
  });
});
