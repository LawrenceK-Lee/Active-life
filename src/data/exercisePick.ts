// Hands a slug picked in the exercise library (pick mode) back to the screen that asked for it.
import { create } from 'zustand';

export type PickTarget = 'routine' | 'session';

type PickState = {
  /** Who opened the library in pick mode. */
  target: PickTarget | null;
  picked: { target: PickTarget; slug: string } | null;
  request: (target: PickTarget) => void;
  deliver: (slug: string) => void;
  clear: () => void;
};

export const useExercisePick = create<PickState>()((set, get) => ({
  target: null,
  picked: null,
  request: (target) => set({ target, picked: null }),
  deliver: (slug) => {
    const target = get().target;
    if (target) set({ picked: { target, slug }, target: null });
  },
  clear: () => set({ picked: null, target: null }),
}));
