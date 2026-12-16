import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import CycleScreen from '../../app/(tabs)/cycle';
import { addDays } from '@/domain/dates';
import { predict, type CycleDayInput } from '@/domain/cycle';
import { ThemeProvider } from '@/theme';
import { phaseLines } from '@/ui/cycle/PhaseCard';

// The first render in a cold, parallel Jest run can be slow.
jest.setTimeout(20000);

const TODAY = '2026-12-16';
const mockUpsert = jest.fn();
const mockDelete = jest.fn();
const mockUpdateProfile = jest.fn();
let mockEnabled = true;
let mockDays: (CycleDayInput & { symptoms: string[]; moods: string[]; notes: string | null })[] =
  [];

function period(start: string, len: number) {
  return Array.from({ length: len }, (_, i) => ({
    date: addDays(start, i),
    flow: 'medium' as const,
    symptoms: [],
    moods: [],
    notes: null,
  }));
}

jest.mock('@/data', () => {
  const mutation = (fn: jest.Mock) => ({
    mutate: fn,
    reset: jest.fn(),
    isPending: false,
    error: null,
  });
  return {
    useCycleEnabled: () => mockEnabled,
    useCycleSnapshot: () => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { predict: p } = require('@/domain/cycle');
      return {
        snapshot: p(mockDays, '2026-12-16'),
        days: mockDays,
        today: '2026-12-16',
        isPending: false,
        error: null,
      };
    },
    useUpsertCycleDay: () => mutation(mockUpsert),
    useDeleteCycleDay: () => mutation(mockDelete),
    useUpdateProfile: () => mutation(mockUpdateProfile),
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
        <CycleScreen />
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

describe('CycleScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockEnabled = true;
    mockDays = [];
  });

  it('explains and offers to turn tracking on when it is off', async () => {
    mockEnabled = false;
    await renderScreen();
    expect(screen.getByText('Cycle tracking is off')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Turn on cycle tracking' }));
    expect(mockUpdateProfile).toHaveBeenCalledWith({ cycle_tracking: true });
    expect(screen.queryByText(/not medical or contraceptive advice/)).toBeNull();
  });

  it('shows the empty state with "Log your period" when nothing is logged', async () => {
    await renderScreen();
    expect(screen.getByText('No periods logged yet')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Log your period' })).toBeTruthy();
    expect(
      screen.getByText('Predictions are estimates and not medical or contraceptive advice.'),
    ).toBeTruthy();
  });

  it('logs today through the sheet with the right payload', async () => {
    mockDays = [
      ...period(addDays(TODAY, -84), 5),
      ...period(addDays(TODAY, -56), 5),
      ...period(addDays(TODAY, -28), 5),
    ];
    await renderScreen();
    expect(screen.getByText(/of ~28/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Log today' }));
    expect(screen.getByText('Log · Today')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Light' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Cramps' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Calm' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(mockUpsert).toHaveBeenCalledWith(
      { date: TODAY, flow: 'light', symptoms: ['cramps'], moods: ['calm'], notes: null },
      expect.anything(),
    );
  });

  it('pre-fills a past logged day from the calendar and disables future days', async () => {
    mockDays = period('2026-12-15', 2).map((d) => ({ ...d, symptoms: ['acne'] }));
    await renderScreen();
    expect(screen.getByTestId('day-2026-12-17').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    await fireEvent.press(screen.getByTestId('day-2026-12-15'));
    expect(screen.getByRole('button', { name: 'Medium' }).props.accessibilityState?.selected).toBe(
      true,
    );
    expect(screen.getByRole('button', { name: 'Acne' }).props.accessibilityState?.selected).toBe(
      true,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Delete entry' }));
    expect(mockDelete).toHaveBeenCalledWith('2026-12-15', expect.anything());
  });

  it('changes month with the arrows', async () => {
    await renderScreen();
    expect(screen.getByTestId('calendar-title').props.children).toEqual(['December', ' ', 2026]);
    await fireEvent.press(screen.getByRole('button', { name: 'Next month' }));
    expect(screen.getByTestId('calendar-title').props.children).toEqual(['January', ' ', 2027]);
  });
});

describe('phaseLines', () => {
  const regular = [
    ...period('2026-09-23', 5),
    ...period('2026-10-21', 5),
    ...period('2026-11-18', 5),
  ];

  it('gives fertile countdown and next period', () => {
    const s = predict(regular, '2026-11-20');
    expect(phaseLines(s, '2026-11-20')).toEqual([
      'Fertile window in ~7 days',
      'Next period ~16 Dec',
    ]);
  });

  it('says "Fertile window now" inside the window', () => {
    const s = predict(regular, '2026-11-29');
    expect(phaseLines(s, '2026-11-29')[0]).toBe('Fertile window now');
  });

  it('shows only the late line when the period is late', () => {
    const s = predict(regular, '2026-12-26');
    expect(s.isLate).toBe(true);
    expect(phaseLines(s, '2026-12-26')).toEqual([`Period ${s.daysLate} days late`]);
  });
});
