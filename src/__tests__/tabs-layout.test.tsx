import { render } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import TabsLayout from '../../app/(tabs)/_layout';
import { ThemeProvider } from '@/theme';

const mockScreens: { name: string; options: { title?: string; href?: unknown } }[] = [];
let mockCycleEnabled = true;

jest.mock('expo-router', () => {
  const Link = ({ children }: { children: ReactNode }) => children;
  Link.displayName = 'Link';
  return { Link };
});
jest.mock('expo-router/js-tabs', () => {
  const Tabs = ({ children }: { children: ReactNode }) => children;
  function Screen(props: { name: string; options: { title?: string; href?: unknown } }) {
    mockScreens.push(props);
    return null;
  }
  Tabs.Screen = Screen;
  return { Tabs };
});
jest.mock('@/data', () => ({ useCycleEnabled: () => mockCycleEnabled }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

async function renderTabs(enabled: boolean) {
  mockScreens.length = 0;
  mockCycleEnabled = enabled;
  await render(
    <ThemeProvider>
      <TabsLayout />
    </ThemeProvider>,
  );
  const shown = mockScreens.filter((s) => s.options.href !== null).map((s) => s.options.title);
  return [...new Set(shown)];
}

describe('TabsLayout cycle gating', () => {
  it('shows the Cycle tab when cycle tracking is on', async () => {
    expect(await renderTabs(true)).toEqual(['Today', 'Cycle', 'Train', 'Eat', 'Calendar']);
  });

  it('hides the Cycle tab (href: null) when cycle tracking is off', async () => {
    expect(await renderTabs(false)).toEqual(['Today', 'Train', 'Eat', 'Calendar']);
    expect(mockScreens.find((s) => s.name === 'cycle')?.options.href).toBeNull();
  });
});
