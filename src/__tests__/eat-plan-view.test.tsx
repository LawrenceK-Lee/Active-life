import { fireEvent, render, screen } from '@testing-library/react-native';

import type { DayNotes, MealPlanDay } from '@/data/mealPlans';
import { buildDayContext } from '@/data/dayContext';
import type { RecipeSummary } from '@/data/recipes';
import { makeHint, type PlanItemRow } from '@/domain/nutrition';
import { ThemeProvider } from '@/theme';
import { PlanView } from '@/ui/eat/PlanView';

const TODAY = '2026-12-16';

function summary(id: string, title: string, meal: RecipeSummary['meal_types']): RecipeSummary {
  return {
    id,
    owner_id: 'me',
    title,
    servings: 2,
    prep_min: null,
    cook_min: null,
    image_url: null,
    tags: id === 'beef' ? ['high-iron'] : [],
    meal_types: meal,
    manual_override: true,
    nutrients: {
      kcal: 600,
      protein_g: 40,
      carbs_g: 50,
      fat_g: 20,
      fibre_g: null,
      sugar_g: null,
      sat_fat_g: null,
      sodium_mg: null,
      iron_mg: 5,
      calcium_mg: null,
      magnesium_mg: null,
      vitamin_c_mg: null,
      coverage: 1,
      sources: [],
    },
  };
}

const mockRecipes = [
  summary('oats', 'Overnight oats', ['breakfast']),
  summary('beef', 'Beef & broccoli stir-fry', ['dinner']),
];

const mockCtx = buildDayContext({
  date: TODAY,
  uid: 'me',
  profile: {
    sex: 'female',
    birth_year: 1994,
    height_cm: 168,
    weight_kg: 62,
    activity_level: 'moderate',
    goal: 'maintain',
    country: 'AU',
    diet_flags: [],
  },
  cycleEnabled: true,
  phaseFor: () => 'menstrual',
  weekPlan: null,
  recipes: mockRecipes,
  recentItems: [],
});

function item(o: Partial<PlanItemRow> & Pick<PlanItemRow, 'slot'>): PlanItemRow {
  return {
    id: `i-${o.slot}`,
    recipeId: null,
    customText: null,
    customNutrients: null,
    servings: 1,
    status: 'planned',
    pinned: false,
    ...o,
  };
}

const mockUnfinalise = jest.fn();
const mockState: { day: MealPlanDay | null; notes: DayNotes } = {
  day: null,
  notes: { hints: {}, reasons: {} },
};

const mutation = (mutate = jest.fn()) => ({ mutate, isPending: false, error: null });

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
}));

jest.mock('@/data', () => ({
  todayIso: () => '2026-12-16',
  mondayOf: (iso: string) => (iso < '2026-12-14' ? '2026-12-07' : '2026-12-14'),
  useCycleEnabled: () => true,
  useDayContext: () => ({ ctx: mockCtx, isLoading: false }),
  useDayNotes: () => mockState.notes,
  useMealPlansRange: () => ({ isPending: false, data: mockState.day ? [mockState.day] : [] }),
  useRecipes: () => ({ data: mockRecipes }),
  useMealPlanMutations: () => ({
    setSlot: mutation(),
    setServings: mutation(),
    markEaten: mutation(),
    markSkipped: mutation(),
    setCustom: mutation(),
    clearSlot: mutation(),
    suggestDay: mutation(),
    suggestWeek: mutation(),
    finaliseDay: mutation(),
    unfinaliseDay: mutation(mockUnfinalise),
  }),
}));

function renderPlan(onShowRecipes = jest.fn(), focusDate?: string) {
  return render(
    <ThemeProvider>
      <PlanView onShowRecipes={onShowRecipes} focusDate={focusDate} />
    </ThemeProvider>,
  );
}

beforeEach(() => {
  mockUnfinalise.mockReset();
  mockState.day = {
    id: 'p1',
    date: TODAY,
    finalisedAt: null,
    items: [
      item({ slot: 'breakfast', recipeId: 'oats', status: 'eaten' }),
      item({ slot: 'dinner', recipeId: 'beef' }),
    ],
  };
  mockState.notes = {
    hints: {
      snack: makeHint(
        'snack',
        { ...mockCtx.input.targets, kcal: 250, protein_g: 20 },
        [],
        'menstrual',
      ),
    },
    reasons: { dinner: ['Iron-rich for your period'] },
  };
});

describe('PlanView', () => {
  it('shows a suggested item with its reason and the eaten chip', async () => {
    await renderPlan();
    expect(screen.getByText('Dinner · suggested')).toBeTruthy();
    expect(screen.getByText('Beef & broccoli stir-fry')).toBeTruthy();
    expect(screen.getByTestId('reasons-dinner')).toHaveTextContent('Iron-rich for your period');
    expect(screen.getByText('Eaten ✓')).toBeTruthy();
    // Eaten + planned: 600 + 600 kcal; Fe shown with cycle tracking on.
    expect(screen.getByText(/1,200 \/ .* kcal/)).toBeTruthy();
    expect(screen.getByText(/Fe 10\/18/)).toBeTruthy();
  });

  it('renders a hint card whose Find a recipe opens Recipes for that meal', async () => {
    const onShowRecipes = jest.fn();
    await renderPlan(onShowRecipes);
    expect(screen.getByTestId('hint-snack')).toHaveTextContent(/~250 kcal snack/);
    await fireEvent.press(screen.getByRole('button', { name: 'Find a recipe' }));
    expect(onShowRecipes).toHaveBeenCalledWith('snack');
    expect(screen.getByRole('button', { name: 'Add custom' })).toBeTruthy();
  });

  it('makes a finalised day read-only with an Edit day button', async () => {
    mockState.day = { ...mockState.day!, finalisedAt: '2026-12-16T20:00:00Z' };
    await renderPlan();
    expect(screen.queryByTestId('slot-actions-dinner')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Suggest my day' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Find a recipe' })).toBeNull();
    expect(screen.getByText('Day finalised ✓')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Edit day' }));
    expect(mockUnfinalise).toHaveBeenCalledWith({ date: TODAY });
  });

  it('offers row actions on an open day', async () => {
    await renderPlan();
    expect(screen.getByTestId('slot-actions-dinner')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Suggest my day' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Finalise day' })).toBeTruthy();
  });
});

describe('PlanView focusDate', () => {
  it('opens on the given date with its week in the strip', async () => {
    await renderPlan(jest.fn(), '2026-12-09');
    expect(screen.getByTestId('week-day-2026-12-07')).toBeTruthy();
    expect(screen.getByTestId('week-day-2026-12-09').props.accessibilityState).toMatchObject({
      selected: true,
    });
    expect(screen.queryByTestId('week-day-2026-12-16')).toBeNull();
  });

  it('opens on today without one', async () => {
    await renderPlan();
    expect(screen.getByTestId('week-day-2026-12-16').props.accessibilityState).toMatchObject({
      selected: true,
    });
  });
});
