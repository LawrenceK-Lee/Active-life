import { fireEvent, render, screen } from '@testing-library/react-native';

import ProgramDetailScreen from '../../app/programs/[id]';
import ProgramsScreen from '../../app/programs/index';
import { programById } from '@/domain/training';
import { ThemeProvider } from '@/theme';

const mockPush = jest.fn();
const mockStart = jest.fn();
const mockStop = jest.fn();
const mockSaveRoutines = jest.fn();
let mockActiveId: string | null = null;
let mockId = 'pilates-foundations';
let mockUserDays = 4;

jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({ id: mockId }),
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }),
}));

jest.mock('@/data/bodyFigure', () => ({ useBodyFigure: () => 'male' }));

jest.mock('@/data', () => ({
  todayLocalIso: () => '2026-12-17',
  useTrainingPrefs: () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { programById: byId } = require('@/domain/training');
    return {
      daysPerWeek: mockUserDays,
      level: 'beginner',
      equipment: 'bodyweight',
      goal: 'maintain',
      includeWarmup: true,
      activeProgram: byId(mockActiveId) ?? null,
      programStartedOn: null,
    };
  },
  useExerciseMap: () => new Map(),
  useSetActiveProgram: () => ({
    start: mockStart,
    stop: mockStop,
    isPending: false,
    isError: false,
  }),
  useSaveProgramRoutines: () => ({
    mutate: mockSaveRoutines,
    isPending: false,
    isSuccess: false,
    isError: false,
  }),
}));

async function renderWithTheme(node: React.ReactElement) {
  await render(<ThemeProvider>{node}</ThemeProvider>);
}

beforeEach(() => {
  mockPush.mockClear();
  mockStart.mockClear();
  mockStop.mockClear();
  mockSaveRoutines.mockClear();
  mockActiveId = null;
  mockId = 'pilates-foundations';
  mockUserDays = 4;
});

describe('ProgramsScreen', () => {
  it('groups programs by level and filters them', async () => {
    await renderWithTheme(<ProgramsScreen />);
    expect(screen.getByTestId('programs-beginner')).toBeTruthy();
    expect(screen.getByTestId('programs-advanced')).toBeTruthy();
    expect(screen.getByText('First Steps Full Body')).toBeTruthy();
    expect(screen.getByText('3 days/week · 25 min · Mat')).toBeTruthy();

    await fireEvent.press(screen.getByText('Pilates'));
    expect(screen.getByText('Pilates Foundations')).toBeTruthy();
    expect(screen.getByText('Pilates Core & Posture')).toBeTruthy();
    expect(screen.queryByText('Strength 5×5')).toBeNull();

    await fireEvent.press(screen.getByText('Advanced'));
    expect(screen.queryByTestId('programs-beginner')).toBeNull();
    expect(screen.getByText('Strength 5×5')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('program-strength-5x5'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/programs/[id]',
      params: { id: 'strength-5x5' },
    });
  });
});

describe('ProgramDetailScreen', () => {
  it('shows the week and starts the program', async () => {
    await renderWithTheme(<ProgramDetailScreen />);
    expect(screen.getByText('Core Basics')).toBeTruthy();
    expect(screen.getByText('Hips & Glutes')).toBeTruthy();
    expect(screen.getAllByText('1 × 60 s').length).toBeGreaterThan(0);
    // The program runs on its own 3 days; the user usually trains 4.
    expect(screen.getByTestId('program-schedule')).toHaveTextContent(
      'Training days: Mon, Wed, Fri',
    );
    expect(screen.getByTestId('program-days-note')).toHaveTextContent(
      'While this program is active it replaces your usual 4 training days.',
    );

    await fireEvent.press(screen.getByText('Start this program'));
    expect(mockStart).toHaveBeenCalledWith(programById('pilates-foundations'), '2026-12-17');

    await fireEvent.press(screen.getByText('Save days as routines'));
    expect(mockSaveRoutines).toHaveBeenCalledWith(programById('pilates-foundations'));
  });

  it('lists the schedule without a note when it matches the usual days', async () => {
    mockUserDays = 3;
    await renderWithTheme(<ProgramDetailScreen />);
    expect(screen.getByTestId('program-schedule')).toHaveTextContent(
      'Training days: Mon, Wed, Fri',
    );
    expect(screen.queryByTestId('program-days-note')).toBeNull();
  });

  it('shows a 6-day schedule', async () => {
    mockId = 'push-pull-legs-x2';
    await renderWithTheme(<ProgramDetailScreen />);
    expect(screen.getByTestId('program-schedule')).toHaveTextContent(
      'Training days: Mon, Tue, Wed, Thu, Fri, Sat',
    );
    expect(screen.getByTestId('program-days-note')).toHaveTextContent(
      /replaces your usual 4 training days\.$/,
    );
  });

  it('offers Stop when the program is active', async () => {
    mockActiveId = 'pilates-foundations';
    await renderWithTheme(<ProgramDetailScreen />);
    expect(screen.getByTestId('program-active-note')).toBeTruthy();
    expect(screen.queryByText('Start this program')).toBeNull();
    await fireEvent.press(screen.getByText('Stop this program'));
    expect(mockStop).toHaveBeenCalled();
  });

  it('handles an unknown id', async () => {
    mockId = 'nope';
    await renderWithTheme(<ProgramDetailScreen />);
    expect(screen.getByText('Program not found.')).toBeTruthy();
  });
});
