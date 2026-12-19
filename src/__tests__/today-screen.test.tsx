import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import TodayScreen from '../../app/(tabs)/index';
import { addDays } from '@/domain/dates';
import { ThemeProvider } from '@/theme';

// The first render in a cold, parallel Jest run can be slow.
jest.setTimeout(20000);

const TODAY = '2026-12-17';
const mockPush = jest.fn();
const mockStart = jest.fn();
const mockSuggest = jest.fn();
let mockEnabled = false;
let mockCycleDays: { date: string; flow: 'medium' }[] = [];
let mockPlanDays: unknown[] = [];
let mockLog: unknown[] = [];
let mockPlans: unknown[] = [];

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }),
}));

jest.mock('@/data', () => {
  const mutation = (fn: jest.Mock = jest.fn()) => ({
    mutate: fn,
    reset: jest.fn(),
    isPending: false,
    error: null,
  });
  return {
    todayIso: () => '2026-12-17',
    mondayOf: () => '2026-12-14',
    useCycleEnabled: () => mockEnabled,
    useCycleSnapshot: () => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { predict } = require('@/domain/cycle');
      return {
        snapshot: predict(mockCycleDays, '2026-12-17'),
        days: mockCycleDays,
        today: '2026-12-17',
        isPending: false,
        error: null,
      };
    },
    useCycleDays: () => ({ data: mockCycleDays }),
    useUpsertCycleDay: () => mutation(),
    useDeleteCycleDay: () => mutation(),
    useProfile: () => ({ data: { username: 'lia' } }),
    useSession: () => ({ session: { user: { id: 'u1' } }, loading: false }),
    useActiveSession: () => null,
    useTrainingPrefs: () => null,
    useExerciseMap: () => new Map(),
    usePhaseFor: () => null,
    useWorkoutStore: (sel: (s: { start: jest.Mock }) => unknown) => sel({ start: mockStart }),
    useWeekPlan: () => ({
      plan: { weekStart: '2026-12-14', days: mockPlanDays, restDays: [] },
      prefs: { daysPerWeek: 3 },
      isLoading: false,
    }),
    useDayLog: () => ({ data: mockLog }),
    useDayContext: () => ({
      ctx: {
        recipes: [{ id: 'r1' }],
        recipesById: new Map([
          ['r1', { id: 'r1', title: 'Spinach & lentil dhal', perServing: { kcal: 600 } }],
        ]),
        input: { targets: { kcal: 2000 } },
      },
      isLoading: false,
    }),
    useMealPlansRange: () => ({ data: mockPlans, isPending: false }),
    useMealPlanMutations: () => ({ suggestDay: mutation(mockSuggest) }),
    usePartnerCycle: () => null,
  };
});

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

async function renderScreen() {
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <TodayScreen />
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

const period = (start: string) =>
  [0, 1, 2, 3].map((i) => ({ date: addDays(start, i), flow: 'medium' as const }));

describe('TodayScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockEnabled = false;
    mockCycleDays = [];
    mockPlanDays = [];
    mockLog = [];
    mockPlans = [];
  });

  it('shows the date line and greeting', async () => {
    await renderScreen();
    expect(screen.getByText('Thursday 17 Dec')).toBeTruthy();
    expect(screen.getByText(/^(Morning|Afternoon|Evening), @lia$/)).toBeTruthy();
  });

  it('hides the phase card and the period quick log when cycle tracking is off', async () => {
    mockCycleDays = period(addDays(TODAY, -1));
    await renderScreen();
    expect(screen.queryByTestId('today-phase-card')).toBeNull();
    expect(screen.queryByTestId('today-phase-empty')).toBeNull();
    expect(screen.queryByText('Log period/symptoms')).toBeNull();
    expect(screen.getByText('Start empty workout')).toBeTruthy();
    expect(screen.getByText('Add meal')).toBeTruthy();
  });

  it('shows the phase card and the period quick log when cycle tracking is on', async () => {
    mockEnabled = true;
    mockCycleDays = period(addDays(TODAY, -1));
    await renderScreen();
    expect(screen.getByText('Menstrual phase · day 2')).toBeTruthy();
    expect(screen.getByText('Go easy today')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('today-phase-card'));
    expect(mockPush).toHaveBeenCalledWith('/cycle');
    await fireEvent.press(screen.getByText('Log period/symptoms'));
    expect(screen.getByText('Log · Today')).toBeTruthy();
  });

  it('asks for a period log when tracking is on but nothing is logged', async () => {
    mockEnabled = true;
    await renderScreen();
    expect(screen.getByText('Log your period to see your phase')).toBeTruthy();
  });

  it('suggests the planned workout and starts it', async () => {
    mockPlanDays = [
      {
        date: TODAY,
        title: 'Lower body',
        focus: [],
        intensity: 'light',
        phase: null,
        exercises: [{ slug: 'goblet-squat', sets: 3, reps: '8–10', restSeconds: 90 }],
        tips: [],
      },
    ];
    await renderScreen();
    expect(screen.getByText('Suggested')).toBeTruthy();
    expect(screen.getByText(/^Lower body · Light · ~\d+ min · 1 exercise$/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Start workout' }));
    expect(mockStart).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Lower body', date: TODAY }),
      'u1',
    );
    expect(mockPush).toHaveBeenCalledWith('/workout/session');
  });

  it('shows a finished workout and a rest day', async () => {
    mockLog = [
      {
        date: TODAY,
        workoutCount: 1,
        totalSets: 14,
        workoutMinutes: 48,
        planFinalised: false,
        planKcal: null,
        cycleFlow: null,
      },
    ];
    await renderScreen();
    expect(screen.getByText('Done ✓ · 48 min · 14 sets')).toBeTruthy();
  });

  it('shows Rest day with a link to Train', async () => {
    await renderScreen();
    expect(screen.getByText('Rest day')).toBeTruthy();
    await fireEvent.press(screen.getByRole('link', { name: 'Browse routines' }));
    expect(mockPush).toHaveBeenCalledWith('/train');
  });

  it('plans today when there is no meal plan, and shows progress when there is one', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: "Plan today's meals" }));
    expect(mockSuggest).toHaveBeenCalled();

    mockPlans = [
      {
        id: 'p1',
        date: TODAY,
        finalisedAt: null,
        items: [
          {
            id: 'i1',
            slot: 'lunch',
            recipeId: 'r1',
            customText: null,
            customNutrients: null,
            servings: 1,
            status: 'eaten',
            pinned: true,
          },
        ],
      },
    ];
    await renderScreen();
    expect(screen.getByText('600 / 2,000 kcal')).toBeTruthy();
    expect(screen.getByLabelText('Lunch: Spinach & lentil dhal, eaten')).toBeTruthy();
  });
});
