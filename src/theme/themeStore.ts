import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { ThemeId, ThemeMode } from './palettes';

export interface ThemeState {
  themeId: ThemeId;
  mode: ThemeMode;
  setThemeId: (themeId: ThemeId) => void;
  setMode: (mode: ThemeMode) => void;
}

export const DEFAULT_THEME: Pick<ThemeState, 'themeId' | 'mode'> = {
  themeId: 'sage',
  mode: 'system',
};

// Synced with profile.theme_id/theme_mode by useThemeProfileSync in src/data.
export const useThemeStore = create<ThemeState>()(
  persist(
    (set) => ({
      ...DEFAULT_THEME,
      setThemeId: (themeId) => set({ themeId }),
      setMode: (mode) => set({ mode }),
    }),
    {
      name: 'active-life.theme',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ themeId: s.themeId, mode: s.mode }),
    },
  ),
);
