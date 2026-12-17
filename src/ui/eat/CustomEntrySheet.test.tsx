import { fireEvent, render, screen } from '@testing-library/react-native';

import type { MealCandidate, MealLookupResult } from '@/domain/nutrition/importTypes';
import { ThemeProvider } from '@/theme';

import { candidateSourceText, CustomEntrySheet, valuesFromCandidate } from './CustomEntrySheet';

const burrito: MealCandidate = {
  name: 'Chicken Burrito',
  brand: 'Burrito Bar',
  serving: '1 burrito (310 g)',
  nutrition: { kcal: 612.4, protein_g: 38.2, carbs_g: 70, fat_g: 18 },
  sourceUrl: 'https://www.burritobar.example/nutrition',
  basis: 'published',
  provider: 'web',
};

let mockResults: MealLookupResult[] = [];
const mockMutate = jest.fn(
  (vars: { query: string; web: boolean }, opts: { onSuccess: (r: MealLookupResult) => void }) => {
    opts.onSuccess(mockResults.shift() ?? { candidates: [], searchedWeb: vars.web });
  },
);

jest.mock('@/data/profile', () => ({ useProfile: () => ({ data: { country: 'AU' } }) }));
let mockAi = true;
jest.mock('@/data/mealLookup', () => ({
  aiLookupsEnabled: () => mockAi,
  useMealLookup: () => ({
    mutate: mockMutate,
    isPending: false,
    isError: false,
    variables: undefined,
  }),
}));

function renderSheet(onSave = jest.fn()) {
  return render(
    <ThemeProvider>
      <CustomEntrySheet visible slot="lunch" onSave={onSave} onClose={jest.fn()} />
    </ThemeProvider>,
  );
}

describe('CustomEntrySheet lookup', () => {
  beforeEach(() => {
    mockMutate.mockClear();
    mockAi = true;
  });

  it('without AI lookups, searches only the databases and asks for calories', async () => {
    mockAi = false;
    mockResults = [{ candidates: [], searchedWeb: false }];
    await renderSheet();
    await fireEvent.changeText(
      screen.getByPlaceholderText('e.g. Chicken burrito from Guzman'),
      'mystery stew',
    );
    await fireEvent.press(screen.getByTestId('meal-lookup'));
    expect(mockMutate.mock.calls.map((c) => c[0])).toEqual([{ query: 'mystery stew', web: false }]);
    expect(screen.queryByText('Search the web')).toBeNull();
    expect(
      screen.getByText('Not in the food databases. Type the calories below, that’s enough.'),
    ).toBeTruthy();
  });

  it('searches the web when the databases have nothing, and a pick fills the fields', async () => {
    mockResults = [
      { candidates: [], searchedWeb: false },
      { candidates: [burrito], searchedWeb: true },
    ];
    const onSave = jest.fn();
    await renderSheet(onSave);
    await fireEvent.changeText(
      screen.getByPlaceholderText('e.g. Chicken burrito from Guzman'),
      'chicken burrito',
    );
    await fireEvent.press(screen.getByTestId('meal-lookup'));
    expect(mockMutate.mock.calls.map((c) => c[0])).toEqual([
      { query: 'chicken burrito', web: false },
      { query: 'chicken burrito', web: true },
    ]);
    await fireEvent.press(screen.getByRole('radio'));
    await fireEvent.press(screen.getByText('Save'));
    expect(onSave).toHaveBeenCalledWith('chicken burrito', {
      kcal: 612,
      protein_g: 38.2,
      carbs_g: 70,
      fat_g: 18,
    });
  });

  it('says to type the calories when nothing is found anywhere', async () => {
    mockResults = [
      { candidates: [], searchedWeb: false },
      { candidates: [], searchedWeb: true, webError: 'AI lookups are not set up on this server.' },
    ];
    await renderSheet();
    await fireEvent.changeText(
      screen.getByPlaceholderText('e.g. Chicken burrito from Guzman'),
      'mystery stew',
    );
    await fireEvent.press(screen.getByTestId('meal-lookup'));
    expect(
      screen.getByText(
        'AI lookups are not set up on this server. Type the calories below, that’s enough.',
      ),
    ).toBeTruthy();
  });

  it('asks for a name before looking up', async () => {
    await renderSheet();
    await fireEvent.press(screen.getByTestId('meal-lookup'));
    expect(mockMutate).not.toHaveBeenCalled();
    expect(screen.getByText('Type what you had first, e.g. "chicken burrito".')).toBeTruthy();
  });
});

describe('candidate helpers', () => {
  it('formats values and the source line', () => {
    expect(valuesFromCandidate(burrito)).toEqual({
      kcal: '612',
      protein_g: '38.2',
      carbs_g: '70',
      fat_g: '18',
      iron_mg: '',
    });
    expect(candidateSourceText(burrito)).toBe('From burritobar.example');
    expect(candidateSourceText({ ...burrito, basis: 'estimate' })).toBe(
      'Estimate for a typical serving',
    );
    expect(candidateSourceText({ ...burrito, sourceUrl: null, provider: 'off' })).toBe(
      'From Open Food Facts',
    );
  });
});
