import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import WorkoutSessionScreen from '../../app/workout/session';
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

async function renderScreen() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity, enabled: false } },
  });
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
