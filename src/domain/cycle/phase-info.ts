// Neutral, non-medical copy per phase. Predictions are estimates, not medical advice.
import type { Phase, PhaseInfo } from './types';

export const PHASE_INFO: Readonly<Record<Phase, PhaseInfo>> = {
  menstrual: {
    label: 'Menstrual',
    shortAdvice: 'Go easy today',
    tip: 'Iron-rich meals and lighter training are suggested.',
  },
  follicular: {
    label: 'Follicular',
    shortAdvice: 'Energy building: good for progress',
    tip: 'A good time to push a little harder in training.',
  },
  ovulatory: {
    label: 'Ovulatory',
    shortAdvice: 'Peak energy: warm up well',
    tip: 'Make the most of the energy, with a thorough warm-up.',
  },
  luteal: {
    label: 'Luteal',
    shortAdvice: 'Steady and moderate',
    tip: 'Steady sessions and regular, satisfying meals are suggested.',
  },
};
