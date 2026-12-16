import { visibleTabs } from './tabs';

describe('visibleTabs', () => {
  it('shows all five tabs with cycle tracking on', () => {
    expect(visibleTabs(true)).toEqual(['index', 'cycle', 'train', 'eat', 'calendar']);
  });

  it('hides Cycle with cycle tracking off', () => {
    expect(visibleTabs(false)).toEqual(['index', 'train', 'eat', 'calendar']);
  });
});
