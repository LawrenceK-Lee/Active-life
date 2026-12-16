import { render, screen } from '@testing-library/react-native';

import type { PartnerCycle, PendingInvite } from '@/data';
import type { CycleSnapshot } from '@/domain/cycle';
import { ThemeProvider } from '@/theme';
import { PartnerCycleCard, partnerCycleLine } from '@/ui/partner/PartnerCycleCard';

import PartnerScreen from '../../app/partner';

const mutation = () => ({
  mutate: jest.fn(),
  reset: jest.fn(),
  isPending: false,
  isSuccess: false,
  error: null,
  data: undefined,
  variables: undefined,
});

const mockState = {
  partner: null as null | Record<string, unknown>,
  invites: [] as PendingInvite[],
  cycleEnabled: true,
  profile: { share_cycle: true, share_recipes: false, show_partner_cycle: true },
  partnerCycle: null as PartnerCycle | null,
};

jest.mock('@/data', () => ({
  usePartner: () => ({ isPending: false, isError: false, data: mockState.partner }),
  usePendingInvites: () => ({ data: mockState.invites, error: null }),
  usePartnerLinkedSince: () => ({ data: '2026-12-01T10:00:00Z' }),
  usePartnerCycle: () => mockState.partnerCycle,
  useProfile: () => ({ data: mockState.profile }),
  useCycleEnabled: () => mockState.cycleEnabled,
  useUpdateProfile: () => mutation(),
  useCreateInvite: () => mutation(),
  useInviteByUsername: () => mutation(),
  useAcceptInvite: () => mutation(),
  useAcceptInviteFrom: () => mutation(),
  useDeclineInvite: () => mutation(),
  useUnlink: () => mutation(),
}));

const PARTNER = {
  id: 'p1',
  username: 'sam.cooks',
  display_name: 'Sam',
  share_recipes: true,
  share_cycle: false,
  cycle_tracking: true,
};

function snapshot(overrides: Partial<CycleSnapshot> = {}): CycleSnapshot {
  return {
    status: 'regular',
    cycleDay: 22,
    phase: 'luteal',
    nextPeriodStart: '2027-01-03',
    nextPeriodWindow: null,
    ovulationDate: null,
    fertileWindow: null,
    daysUntilNextPeriod: 7,
    isLate: false,
    daysLate: 0,
    stats: { cycleLength: 28, periodLength: 5, sd: 1, sampleSize: 3, confidence: 'regular' },
    ...overrides,
  };
}

const renderScreen = () =>
  render(
    <ThemeProvider>
      <PartnerScreen />
    </ThemeProvider>,
  );

beforeEach(() => {
  mockState.partner = null;
  mockState.invites = [];
  mockState.cycleEnabled = true;
  mockState.partnerCycle = null;
});

describe('PartnerScreen', () => {
  it('not linked: invite, share a code, join, and an outgoing code', async () => {
    mockState.invites = [
      {
        link_id: 'l1',
        direction: 'outgoing',
        other_username: null,
        invite_code: 'ABCD2345',
        created_at: '2026-12-16T10:00:00Z',
        expires_at: '2026-12-23T10:00:00Z',
      },
    ];
    await renderScreen();
    expect(screen.getByText('Invite by username')).toBeTruthy();
    expect(screen.getByText('Share a code')).toBeTruthy();
    expect(screen.getByText('Have a code?')).toBeTruthy();
    expect(screen.getByTestId('invite-code').props.children).toBe('ABCD2345');
    expect(screen.getByText('Code ABCD2345 · expires 23 Dec')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cancel invite' })).toBeTruthy();
    expect(screen.queryByTestId('partner-card')).toBeNull();
  });

  it('not linked without a code: offers Get invite code', async () => {
    await renderScreen();
    expect(screen.getByRole('button', { name: 'Get invite code' })).toBeTruthy();
  });

  it('incoming invite: shows who and Accept / Decline', async () => {
    mockState.invites = [
      {
        link_id: 'l2',
        direction: 'incoming',
        other_username: 'sam.cooks',
        invite_code: null,
        created_at: '2026-12-16T10:00:00Z',
        expires_at: '2026-12-23T10:00:00Z',
      },
    ];
    await renderScreen();
    expect(screen.getByText('@sam.cooks wants to link')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Accept' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Decline' })).toBeTruthy();
  });

  it('linked: partner card, share toggles, what they share and Unlink', async () => {
    mockState.partner = PARTNER;
    await renderScreen();
    expect(screen.getByText('@sam.cooks')).toBeTruthy();
    expect(screen.getByText('Sam')).toBeTruthy();
    expect(screen.getByText('Linked since 1 Dec 2026')).toBeTruthy();
    const cycle = screen.getByTestId('toggle-share-cycle');
    expect(cycle.props.value).toBe(true);
    expect(cycle.props.disabled).toBeFalsy();
    expect(screen.getByTestId('toggle-share-recipes').props.value).toBe(false);
    expect(screen.getByTestId('partner-shares-line')).toHaveTextContent(
      'What they share with you: cycle no · recipes yes',
    );
    expect(screen.getByRole('button', { name: 'Unlink' })).toBeTruthy();
    expect(screen.queryByText('Invite by username')).toBeNull();
  });

  it('disables Share my cycle while my cycle tracking is off', async () => {
    mockState.partner = PARTNER;
    mockState.cycleEnabled = false;
    await renderScreen();
    const cycle = screen.getByTestId('toggle-share-cycle');
    expect(cycle.props.disabled).toBe(true);
    expect(cycle.props.value).toBe(false);
    expect(screen.getByText('Paused while cycle tracking is off')).toBeTruthy();
  });

  it('shows the partner cycle card when linked and shared', async () => {
    mockState.partner = PARTNER;
    mockState.partnerCycle = { username: 'sam.cooks', snapshot: snapshot(), today: '2026-12-27' };
    await renderScreen();
    expect(screen.getByText('@sam.cooks · Luteal · day 22 · next period ~3 Jan')).toBeTruthy();
    expect(screen.getByText('Partner · read only')).toBeTruthy();
  });
});

describe('PartnerCycleCard', () => {
  it('renders nothing when usePartnerCycle is null', async () => {
    await render(<PartnerCycleCard />);
    expect(screen.queryByTestId('partner-cycle-card')).toBeNull();
    expect(screen.toJSON()).toBeNull();
  });

  it('describes a late period', () => {
    expect(
      partnerCycleLine({
        username: 'sam',
        today: '2027-01-05',
        snapshot: snapshot({ isLate: true, daysLate: 2 }),
      }),
    ).toBe('@sam · period 2 days late');
  });
});
