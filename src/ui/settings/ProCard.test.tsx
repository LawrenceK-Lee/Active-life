import { fireEvent, render, screen } from '@testing-library/react-native';

import { ThemeProvider } from '@/theme';

import { ProCard, proStatusText } from './ProCard';

const mockMutate = jest.fn();
let mockStatus = { active: false, source: null as null | 'comp', expiresAt: null as null | string };
jest.mock('@/data/entitlements', () => ({
  useProStatus: () => ({ status: mockStatus, isPending: false }),
  useRedeemAccessCode: () => ({ mutate: mockMutate, isPending: false }),
}));

async function renderCard(allowCodes = true) {
  await render(
    <ThemeProvider>
      <ProCard allowCodes={allowCodes} />
    </ThemeProvider>,
  );
}

describe('ProCard', () => {
  beforeEach(() => {
    mockMutate.mockReset();
    mockStatus = { active: false, source: null, expiresAt: null };
  });

  it('redeems a normalised code, and checks its shape first', async () => {
    await renderCard();
    expect(screen.getByTestId('pro-status').props.children).toBe('Free plan');
    const input = screen.getByPlaceholderText('e.g. FRIENDS-2027');
    await fireEvent.changeText(input, 'abc');
    await fireEvent.press(screen.getByText('Redeem'));
    expect(mockMutate).not.toHaveBeenCalled();
    expect(screen.getByText('Codes are 6–32 letters, numbers or dashes.')).toBeTruthy();

    await fireEvent.changeText(input, ' friends-2027 ');
    await fireEvent.press(screen.getByText('Redeem'));
    expect(mockMutate.mock.calls[0][0]).toBe('FRIENDS-2027');
  });

  it('offers no code field where codes are not allowed (native apps)', async () => {
    await renderCard(false);
    expect(screen.getByText('Free plan')).toBeTruthy();
    expect(screen.queryByText('Redeem')).toBeNull();
  });

  it('shows complimentary access and hides the code field', async () => {
    mockStatus = { active: true, source: 'comp', expiresAt: null };
    await renderCard();
    expect(screen.getByText('Complimentary access, no end date')).toBeTruthy();
    expect(screen.queryByText('Redeem')).toBeNull();
  });
});

it('proStatusText covers each source', () => {
  expect(proStatusText({ active: true, source: 'store', expiresAt: null })).toBe(
    'Subscribed, no end date',
  );
  expect(
    proStatusText({ active: true, source: 'code', expiresAt: '2027-03-01T12:00:00Z' }),
  ).toMatch(/^Access code, until /);
});
