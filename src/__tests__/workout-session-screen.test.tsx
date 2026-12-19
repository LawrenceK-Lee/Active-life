import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import WorkoutSessionScreen from '../../app/workout/session';
import type { ExerciseListItem, PrevSet } from '@/data';
import { exercisesKey, sessionsKey } from '@/data/training';
import { useWorkoutStore } from '@/data/workoutSession';
import { ThemeProvider } from '@/theme';

jest.mock('@/data/auth', () => ({
  useSession: () => ({ session: { user: { id: 'u1' } }, loading: false }),
}));
jest.mock('@/data/profile', () => ({
  useProfile: () => ({ data: undefined }),
  useUpdateProfile: () => ({ mutate: jest.fn() }),
}));
jest.mock('@/data/restNotifications', () => ({
  ensureNotificationPermission: jest.fn(() => Promise.resolve(false)),
  scheduleRestEnd: jest.fn(() => Promise.resolve(null)),
  cancelRestEnd: jest.fn(() => Promise.resolve()),
}));
jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: jest.fn(() => Promise.resolve()),
  deactivateKeepAwake: jest.fn(() => Promise.resolve()),
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
  Stack: { Screen: () => null },
}));

const T0 = new Date('2026-12-16T08:00:00Z').getTime();

async function renderScreen(seed?: (client: QueryClient) => void) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity, enabled: false } },
  });
  seed?.(client);
  await render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <WorkoutSessionScreen />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

describe('WorkoutSessionScreen', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: T0 });
    useWorkoutStore.setState({ session: null, ownerId: null, restNotificationId: null });
    useWorkoutStore.getState().start(
      {
        source: 'plan',
        title: 'Lower A',
        date: '2026-12-16',
        exercises: [{ slug: 'goblet_squat', sets: 3, reps: '8–10', restSeconds: 90 }],
      },
      'u1',
    );
  });

  afterEach(async () => {
    await act(async () => {
      useWorkoutStore.getState().discard();
    });
    jest.useRealTimers();
  });

  it('shows the rest bar after completing a set and counts down from timestamps', async () => {
    await renderScreen();
    expect(screen.queryByTestId('rest-timer')).toBeNull();
    expect(screen.getByText('Lower A')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('toggle-e0-0'));
    expect(screen.getByTestId('rest-timer')).toBeTruthy();
    expect(screen.getByText('1:30')).toBeTruthy();
    // The set took its reps from the target's lower bound.
    expect(useWorkoutStore.getState().session?.exercises[0].sets[0]).toEqual({
      weightKg: null,
      reps: 8,
      completed: true,
    });

    await act(async () => {
      jest.advanceTimersByTime(10_000);
    });
    expect(screen.getByText('1:20')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Rest 15 seconds more'));
    expect(screen.getByText('1:35')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Skip rest'));
    expect(screen.queryByTestId('rest-timer')).toBeNull();
  });
});

describe('WorkoutSessionScreen: warm-up and timed sets', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: T0 });
    useWorkoutStore.setState({ session: null, ownerId: null, restNotificationId: null });
    useWorkoutStore.getState().start(
      {
        source: 'plan',
        title: 'Core Basics',
        date: '2026-12-16',
        exercises: [
          { slug: 'pilates_plank', sets: 2, reps: '45 s', restSeconds: 30, targetSeconds: 45 },
        ],
        warmup: [
          { slug: 'marching_in_place', name: 'Marching in Place', seconds: 45, kind: 'cardio' },
          { slug: 'cat_stretch', name: 'Cat Stretch', seconds: 40, kind: 'mobility' },
          { slug: 'dead_bug', name: 'Dead Bug', seconds: 35, kind: 'mobility' },
        ],
      },
      'u1',
    );
  });

  afterEach(async () => {
    await act(async () => {
      useWorkoutStore.getState().discard();
    });
    jest.useRealTimers();
  });

  it('runs the warm-up move by move, then can be skipped', async () => {
    await renderScreen();
    expect(screen.getByText('Warm-up · 2 min')).toBeTruthy();
    expect(screen.getByText('Cat Stretch')).toBeTruthy();

    await fireEvent.press(screen.getByText('Start warm-up'));
    expect(screen.getByTestId('warmup-running')).toBeTruthy();
    expect(screen.getByText('Next up: Cat Stretch')).toBeTruthy();
    expect(within(screen.getByTestId('warmup-running')).getByText('0:45')).toBeTruthy();

    await act(async () => {
      jest.advanceTimersByTime(46_000);
    });
    expect(useWorkoutStore.getState().session?.warmup?.index).toBe(1);
    expect(screen.getByText('Next up: Dead Bug')).toBeTruthy();

    await fireEvent.press(screen.getByText('Skip move'));
    expect(screen.getByText('Last move')).toBeTruthy();

    await fireEvent.press(screen.getByText('Skip warm-up'));
    expect(screen.queryByTestId('warmup-card')).toBeNull();
    // Warm-up moves are never logged.
    expect(useWorkoutStore.getState().finish()?.sets).toEqual([]);
  });

  it('runs a timed set countdown and logs its duration', async () => {
    await renderScreen();
    expect(screen.getByText('TIME')).toBeTruthy();
    expect(screen.queryByText('KG')).toBeNull();

    await fireEvent.press(screen.getByTestId('timer-e0-0'));
    expect(screen.getByLabelText('Set 1, 0:45 left. Stop and log the time held')).toBeTruthy();

    await act(async () => {
      jest.advanceTimersByTime(20_000);
    });
    expect(within(screen.getByTestId('timer-e0-0')).getByText('0:25')).toBeTruthy();

    await act(async () => {
      jest.advanceTimersByTime(26_000);
    });
    expect(useWorkoutStore.getState().session?.exercises[0].sets[0]).toEqual({
      weightKg: null,
      reps: null,
      durationSeconds: 45,
      completed: true,
    });
    expect(screen.getByTestId('rest-timer')).toBeTruthy();
    expect(within(screen.getByTestId('timer-e0-0')).getByText('45 s')).toBeTruthy();

    // Stopping early logs the time held.
    await fireEvent.press(screen.getByTestId('timer-e0-1'));
    await act(async () => {
      jest.advanceTimersByTime(12_000);
    });
    await fireEvent.press(screen.getByTestId('timer-e0-1'));
    expect(useWorkoutStore.getState().session?.exercises[0].sets[1]).toMatchObject({
      durationSeconds: 12,
      completed: true,
    });
    expect(
      useWorkoutStore
        .getState()
        .finish()
        ?.sets.map((s) => s.durationSeconds),
    ).toEqual([45, 12]);
  });
});

describe('WorkoutSessionScreen: weight column for mat and bodyweight moves', () => {
  const item = (slug: string, equipment: string, category: string): ExerciseListItem => ({
    id: slug,
    slug,
    name: slug,
    primaryMuscles: [],
    secondaryMuscles: [],
    equipment,
    level: 'beginner',
    category,
    measure: 'reps',
    imageStart: null,
  });
  const seedData = (prev: Record<string, PrevSet[]>) => (client: QueryClient) => {
    client.setQueryData(exercisesKey, [
      item('pilates_saw', 'mat', 'pilates'),
      item('pushups', 'body only', 'strength'),
      item('goblet_squat', 'kettlebells', 'strength'),
    ]);
    client.setQueryData(
      [...sessionsKey('u1'), 'last-sets', ['goblet_squat', 'pilates_saw', 'pushups']],
      prev,
    );
  };

  beforeEach(() => {
    jest.useFakeTimers({ now: T0 });
    useWorkoutStore.setState({ session: null, ownerId: null, restNotificationId: null });
    useWorkoutStore.getState().start(
      {
        source: 'plan',
        title: 'Mixed',
        date: '2026-12-16',
        exercises: [
          { slug: 'pilates_saw', sets: 2, reps: '8', restSeconds: 30 },
          { slug: 'pushups', sets: 1, reps: '10', restSeconds: 60 },
          { slug: 'goblet_squat', sets: 1, reps: '8–10', restSeconds: 90 },
        ],
      },
      'u1',
    );
  });

  afterEach(async () => {
    await act(async () => {
      useWorkoutStore.getState().discard();
    });
    jest.useRealTimers();
  });

  it('shows only reps for mat moves until "+ kg" reveals the weight', async () => {
    await renderScreen(seedData({}));
    const saw = within(screen.getByTestId('exercise-e0'));
    expect(saw.queryByText('KG')).toBeNull();
    expect(saw.getByText('REPS')).toBeTruthy();
    expect(saw.queryByLabelText('Set 1 weight in kilograms')).toBeNull();
    // Bodyweight with no logged weight: reps only too; equipment moves keep KG.
    expect(within(screen.getByTestId('exercise-e1')).queryByText('KG')).toBeNull();
    expect(within(screen.getByTestId('exercise-e2')).getByText('KG')).toBeTruthy();
    expect(screen.queryByTestId('show-weight-e2')).toBeNull();

    // Completing a set logs reps with no weight.
    await fireEvent.press(screen.getByTestId('toggle-e0-0'));
    expect(useWorkoutStore.getState().session?.exercises[0].sets[0]).toEqual({
      weightKg: null,
      reps: 8,
      completed: true,
    });

    await fireEvent.press(screen.getByTestId('show-weight-e0'));
    expect(saw.getByText('KG')).toBeTruthy();
    expect(saw.getByLabelText('Set 2 weight in kilograms')).toBeTruthy();
    expect(screen.queryByTestId('show-weight-e0')).toBeNull();
    // Only that exercise.
    expect(within(screen.getByTestId('exercise-e1')).queryByText('KG')).toBeNull();
  });

  it('shows the weight column when the previous session logged a weight', async () => {
    await renderScreen(
      seedData({
        pushups: [{ weightKg: 10, reps: 8 }],
        pilates_saw: [{ weightKg: 0, reps: 8 }],
      }),
    );
    expect(within(screen.getByTestId('exercise-e1')).getByText('KG')).toBeTruthy();
    expect(screen.queryByTestId('show-weight-e1')).toBeNull();
    // A logged 0 kg is not a weight.
    expect(within(screen.getByTestId('exercise-e0')).queryByText('KG')).toBeNull();

    // Hidden weight never copies the previous 0 kg into the set.
    await fireEvent.press(screen.getByTestId('toggle-e0-0'));
    expect(useWorkoutStore.getState().session?.exercises[0].sets[0].weightKg).toBeNull();
    await fireEvent.press(screen.getByTestId('toggle-e1-0'));
    expect(useWorkoutStore.getState().session?.exercises[1].sets[0]).toMatchObject({
      weightKg: 10,
      reps: 8,
    });
  });
});
