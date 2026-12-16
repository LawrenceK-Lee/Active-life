import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import CalendarScreen from '../../app/(tabs)/calendar';
import { ThemeProvider } from '@/theme';

jest.setTimeout(20000);

const mockPush = jest.fn();
let mockEnabled = false;
const DAYS = [
  { date: '2026-12-15', flow: 'medium', symptoms: ['cramps'], moods: ['tired'], notes: null },
  { date: '2026-12-16', flow: 'light', symptoms: [], moods: [], notes: null },
];
const LOG = [
  {
    date: '2026-12-12',
    workoutCount: 1,
    totalSets: 14,
    workoutMinutes: 48,
    planFinalised: true,
    planKcal: 1980,
    cycleFlow: null,
  },
  {
    date: '2026-12-15',
    workoutCount: 0,
    totalSets: 0,
    workoutMinutes: 0,
    planFinalised: false,
    planKcal: null,
    cycleFlow: 'medium',
  },
];

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }),
}));

jest.mock('@/data', () => ({
  todayIso: () => '2026-12-17',
  useCycleEnabled: () => mockEnabled,
  useCycleDays: () => ({ data: DAYS }),
  useDayLog: () => ({ data: LOG }),
  usePhaseFor: () => {
    if (!mockEnabled) return null;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { phaseOn } = require('@/domain/cycle');
    return (date: string) => phaseOn(DAYS, date, '2026-12-17');
  },
  useSessionHistory: () => ({
    data: [
      {
        id: 's1',
        date: '2026-12-12',
        title: 'Upper body',
        startedAt: '',
        finishedAt: '',
        durationSeconds: 48 * 60,
        setCount: 14,
      },
    ],
  }),
  useMealPlansRange: () => ({ data: [] }),
  useRecipes: () => ({ data: [] }),
  recipeToLite: (r: unknown) => r,
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

async function renderScreen() {
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <CalendarScreen />
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

describe('CalendarScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockEnabled = false;
  });

  it('shows workout and meal dots with an accessible label', async () => {
    await renderScreen();
    expect(screen.getByTestId('calendar-month-title').props.children).toBe('December');
    expect(screen.getByTestId('cal-dot-workout-2026-12-12')).toBeTruthy();
    expect(screen.getByTestId('cal-dot-meals-2026-12-12')).toBeTruthy();
    expect(screen.getByLabelText('12 December, workout done, meals finalised')).toBeTruthy();
  });

  it('hides period tints, the cycle legend and the cycle row when tracking is off', async () => {
    await renderScreen();
    expect(screen.queryByTestId('cal-tint-period-2026-12-15')).toBeNull();
    expect(screen.queryByText('Period')).toBeNull();
    expect(screen.queryByText('Fertile')).toBeNull();
    expect(screen.getByText('Workout')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('cal-day-2026-12-15'));
    expect(screen.getByText('Tue 15 Dec')).toBeTruthy();
    expect(screen.getByText('Nothing logged')).toBeTruthy();
  });

  it('shows period tints, legend and the cycle row when tracking is on', async () => {
    mockEnabled = true;
    await renderScreen();
    expect(screen.getByTestId('cal-tint-period-2026-12-15')).toBeTruthy();
    expect(screen.getByText('Period')).toBeTruthy();
    expect(screen.getByText('Fertile')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('cal-day-2026-12-15'));
    expect(screen.getByTestId('day-detail-cycle')).toBeTruthy();
    expect(screen.getByText('Menstrual · day 1 · medium flow · Cramps, Tired')).toBeTruthy();
  });

  it('lists the day detail and opens the session', async () => {
    await renderScreen();
    expect(screen.getByText('Thu 17 Dec')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('cal-day-2026-12-12'));
    expect(screen.getByText('Sat 12 Dec')).toBeTruthy();
    expect(screen.getByText('Meals finalised · 1,980 kcal')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Upper body · 48 min · 14 sets' }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/workout/[id]', params: { id: 's1' } });
    await fireEvent.press(screen.getByTestId('day-detail-meals'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/eat', params: { date: '2026-12-12' } });
  });

  it('changes month and returns to the current one from the title', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Next month' }));
    expect(screen.getByTestId('calendar-month-title').props.children).toBe('January 2027');
    await fireEvent.press(screen.getByRole('button', { name: 'January 2027. Go to this month' }));
    expect(screen.getByTestId('calendar-month-title').props.children).toBe('December');
  });
});
