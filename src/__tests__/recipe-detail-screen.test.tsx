import { fireEvent, render, screen } from '@testing-library/react-native';

import type { Recipe } from '@/data/recipes';
import { emptyNutrients } from '@/domain/nutrition/macros';
import { ThemeProvider } from '@/theme';

import RecipeDetailScreen from '../../app/recipe/[id]';

const mockUpdateProfile = jest.fn();
const mockSetSlot = jest.fn();
const mockState = {
  uid: 'me',
  showMacros: false as boolean | undefined,
  recipe: null as Recipe | null,
};

jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({ id: 'r1' }),
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
}));

jest.mock('@/data', () => {
  const actual = jest.requireActual('@/data/recipes');
  return {
    totalMinutes: actual.totalMinutes,
    todayIso: () => '2026-12-16',
    mondayOf: () => '2026-12-14',
    useMealPlanMutations: () => ({
      setSlot: { mutate: mockSetSlot, isPending: false, error: null },
    }),
    useSession: () => ({ session: { user: { id: mockState.uid } }, loading: false }),
    useRecipe: () => ({ isPending: false, isError: false, data: mockState.recipe }),
    useProfile: () => ({
      data: { username: 'me.cooks', show_macros: mockState.showMacros },
    }),
    usePartner: () => ({
      data: { id: 'partner', username: 'sam.cooks', display_name: null, share_recipes: true },
    }),
    useUpdateProfile: () => ({ mutate: mockUpdateProfile }),
    useDeleteRecipe: () => ({ mutate: jest.fn(), isPending: false, isError: false }),
  };
});

function recipe(overrides: Partial<Recipe> = {}): Recipe {
  return {
    id: 'r1',
    owner_id: 'me',
    title: 'Beef & broccoli stir-fry',
    servings: 2,
    prep_min: 10,
    cook_min: 15,
    image_url: null,
    tags: ['asian', 'high-protein'],
    meal_types: ['dinner'],
    manual_override: false,
    instructions: 'Slice the beef.\nStir-fry everything.',
    nutrients: {
      ...emptyNutrients(),
      kcal: 259.4,
      protein_g: 36.1,
      carbs_g: 2.6,
      fat_g: 9.8,
      iron_mg: 3.96,
      coverage: 1,
      sources: ['afcd'],
    },
    ingredients: [
      {
        id: 'i1',
        position: 0,
        food_ref: 'afcd:F000739',
        name: 'Beef, rump steak, lean, raw',
        qty: 300,
        unit: 'g',
        grams: 300,
        nutrients: null,
        manual: false,
      },
    ],
    ...overrides,
  };
}

beforeEach(() => {
  mockUpdateProfile.mockReset();
  mockSetSlot.mockReset();
  mockState.uid = 'me';
  mockState.showMacros = false;
  mockState.recipe = recipe();
});

describe('RecipeDetailScreen', () => {
  it('hides macros when the toggle is off', async () => {
    await renderScreen();
    expect(screen.getByText('Beef & broccoli stir-fry')).toBeTruthy();
    expect(screen.getByText('by @me.cooks · 25 min')).toBeTruthy();
    expect(screen.queryByText('iron mg')).toBeNull();
    expect(screen.queryByTestId('macro-grid')).toBeNull();
  });

  it('hides macros for a profile without a saved choice (default off)', async () => {
    mockState.showMacros = undefined;
    await renderScreen();
    expect(screen.queryByTestId('macro-grid')).toBeNull();
    expect(screen.getByTestId('show-macros').props.value).toBe(false);
  });

  it('shows kcal, macros, iron and the source when on', async () => {
    mockState.showMacros = true;
    await renderScreen();
    expect(screen.getByText('259')).toBeTruthy();
    expect(screen.getByText('36g')).toBeTruthy();
    expect(screen.getByText('iron mg')).toBeTruthy();
    expect(screen.getByText('4')).toBeTruthy();
    expect(screen.getByText('Per serving · AFCD (Australia)')).toBeTruthy();
    expect(screen.queryByText(/Partial data/)).toBeNull();
  });

  it('toggling macros updates the profile and reveals iron', async () => {
    await renderScreen();
    await fireEvent(screen.getByTestId('show-macros'), 'valueChange', true);
    expect(mockUpdateProfile).toHaveBeenCalledWith({ show_macros: true });
    expect(screen.getByText('iron mg')).toBeTruthy();
  });

  it('notes partial data below 90% coverage', async () => {
    mockState.showMacros = true;
    const r = recipe();
    mockState.recipe = { ...r, nutrients: { ...r.nutrients!, coverage: 0.6 } };
    await renderScreen();
    expect(screen.getByText(/Partial data/)).toBeTruthy();
  });

  it('scales ingredient quantities with the servings stepper', async () => {
    await renderScreen();
    expect(screen.getByText('300 g')).toBeTruthy();
    const more = screen.getAllByLabelText('More servings');
    await fireEvent.press(more[more.length - 1]); // the sheet's stepper
    expect(screen.getByText('450 g')).toBeTruthy();
  });

  it('offers Edit and Delete to the owner', async () => {
    await renderScreen();
    expect(screen.getByText('Edit')).toBeTruthy();
    expect(screen.getByText('Delete')).toBeTruthy();
  });

  it("is read-only for a partner's recipe", async () => {
    mockState.recipe = recipe({ owner_id: 'partner' });
    await renderScreen();
    expect(screen.getByText('by @sam.cooks · 25 min')).toBeTruthy();
    expect(screen.queryByText('Edit')).toBeNull();
    expect(screen.queryByText('Delete')).toBeNull();
  });

  it('Add to plan creates a pinned planned item for the chosen day, slot and servings', async () => {
    mockState.recipe = recipe();
    await renderScreen();
    await fireEvent.press(screen.getByTestId('add-to-plan'));
    // Defaults: today and the recipe's first meal type.
    expect(screen.getByTestId('plan-slot-dinner').props.accessibilityState.selected).toBe(true);
    await fireEvent.press(screen.getByTestId('plan-day-2026-12-22'));
    await fireEvent.press(screen.getByTestId('plan-slot-lunch'));
    const more = screen.getAllByLabelText('More servings');
    await fireEvent.press(more[more.length - 1]); // the sheet's stepper
    await fireEvent.press(screen.getByTestId('add-to-plan-confirm'));
    expect(mockSetSlot).toHaveBeenCalledWith(
      { date: '2026-12-22', slot: 'lunch', recipeId: 'r1', servings: 1.5, pinned: true },
      expect.anything(),
    );
  });
});

function renderScreen() {
  return render(
    <ThemeProvider>
      <RecipeDetailScreen />
    </ThemeProvider>,
  );
}
