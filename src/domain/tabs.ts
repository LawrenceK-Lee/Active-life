// Bottom tabs (docs/SPEC.md §10, §9a): the Cycle tab is only shown while cycle tracking is on.
export const TAB_NAMES = ['index', 'cycle', 'train', 'eat', 'calendar'] as const;
export type TabName = (typeof TAB_NAMES)[number];

export function visibleTabs(cycleEnabled: boolean): TabName[] {
  return TAB_NAMES.filter((t) => cycleEnabled || t !== 'cycle');
}
