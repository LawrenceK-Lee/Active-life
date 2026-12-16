import { fireEvent, render, screen } from '@testing-library/react-native';

import { ThemeProvider } from '@/theme';
import { ProfileGoalsCard } from '@/ui/settings/ProfileGoalsCard';

const mockUpdate = jest.fn();

jest.mock('@/data', () => ({
  useProfile: () => ({
    data: {
      id: 'u1',
      sex: null,
      birth_year: 1994,
      height_cm: 168,
      weight_kg: 62,
      goal: 'maintain',
      activity_level: 'moderate',
      diet_flags: [],
      country: 'AU',
      training_days_per_week: 3,
    },
  }),
  useUpdateProfile: () => ({ mutate: mockUpdate, isPending: false, error: null }),
}));

async function renderCard() {
  await render(
    <ThemeProvider>
      <ProfileGoalsCard />
    </ThemeProvider>,
  );
}

describe('ProfileGoalsCard', () => {
  beforeEach(() => mockUpdate.mockClear());

  it('pre-fills from the profile and saves the edited fields', async () => {
    await renderCard();
    expect(screen.getByTestId('profile-country').props.children).toBe('Australia');
    const save = screen.getByTestId('profile-goals-save');
    expect(save.props.accessibilityState.disabled).toBe(true);

    await fireEvent.press(screen.getByText('Female'));
    await fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '64.5');
    await fireEvent.press(screen.getByText('Lose weight'));
    await fireEvent.press(screen.getByText('Vegan'));
    await fireEvent.changeText(screen.getByLabelText('Search countries'), 'new zea');
    await fireEvent.press(screen.getByRole('button', { name: 'New Zealand' }));
    await fireEvent.press(screen.getByRole('button', { name: '5 days a week' }));
    await fireEvent.press(screen.getByTestId('profile-goals-save'));

    expect(mockUpdate).toHaveBeenCalledWith(
      {
        sex: 'female',
        birth_year: 1994,
        height_cm: 168,
        weight_kg: 64.5,
        goal: 'lose',
        activity_level: 'moderate',
        diet_flags: ['vegan'],
        country: 'NZ',
        training_days_per_week: 5,
      },
      expect.anything(),
    );
  });

  it('blocks saving an out-of-range value', async () => {
    await renderCard();
    await fireEvent.changeText(screen.getByLabelText('Height (cm)'), '20');
    expect(screen.getByText('Enter 100–250 cm')).toBeTruthy();
    expect(screen.getByTestId('profile-goals-save').props.accessibilityState.disabled).toBe(true);
  });
});
