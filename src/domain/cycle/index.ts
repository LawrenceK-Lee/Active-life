// Pure cycle engine (see docs/SPEC.md §6). No React, no IO; `today` is always passed in.
// Predictions are estimates from logged history and are not medical or contraceptive advice.
export { derivePeriods } from './periods';
export { cycleStats } from './stats';
export { predict, phaseOn, calendarMarks } from './predict';
export { PHASE_INFO } from './phase-info';
export type {
  CalendarMark,
  Confidence,
  CycleDayInput,
  CycleSnapshot,
  CycleStats,
  CycleStatus,
  Flow,
  Period,
  Phase,
  PhaseInfo,
} from './types';
