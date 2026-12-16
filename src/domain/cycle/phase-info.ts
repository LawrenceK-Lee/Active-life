// Neutral, non-medical copy per phase. Predictions are estimates, not medical advice.
import type { Phase, PhaseInfo } from './types';

export const PHASE_INFO: Readonly<Record<Phase, PhaseInfo>> = {
  menstrual: { label: 'Menstrual', shortAdvice: 'Go easy today' },
  follicular: { label: 'Follicular', shortAdvice: 'Energy building: good for progress' },
  ovulatory: { label: 'Ovulatory', shortAdvice: 'Peak energy: warm up well' },
  luteal: { label: 'Luteal', shortAdvice: 'Steady and moderate' },
};
