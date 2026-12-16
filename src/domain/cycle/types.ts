// Cycle engine types. All dates are ISO `YYYY-MM-DD` strings.

export type Flow = 'none' | 'spotting' | 'light' | 'medium' | 'heavy';

export type CycleDayInput = { date: string; flow: Flow };

export type Phase = 'menstrual' | 'follicular' | 'ovulatory' | 'luteal';

export type Confidence = 'learning' | 'regular' | 'irregular';

export type CycleStatus = 'no-data' | Confidence;

export type Period = {
  start: string;
  /** Last logged day of the period (bleeding, or spotting that extends it). */
  end: string;
  /** Only the latest period can be ongoing: its last day is today or yesterday. */
  ongoing: boolean;
};

export type CycleStats = {
  /** Predicted cycle length in days (21–45). */
  cycleLength: number;
  /** Predicted period length in days (2–10). */
  periodLength: number;
  /** Sample standard deviation of the cycles used (0 when fewer than 2). */
  sd: number;
  /** Number of valid cycles used (0–6). */
  sampleSize: number;
  confidence: Confidence;
};

export type CycleSnapshot = {
  status: CycleStatus;
  cycleDay: number | null;
  phase: Phase | null;
  nextPeriodStart: string | null;
  nextPeriodWindow: [string, string] | null;
  ovulationDate: string | null;
  fertileWindow: [string, string] | null;
  /** nextPeriodStart − today; zero or negative once the expected day has passed. */
  daysUntilNextPeriod: number | null;
  isLate: boolean;
  daysLate: number;
  stats: CycleStats;
};

export type CalendarMark = {
  logged?: Flow;
  predictedPeriod?: boolean;
  fertile?: boolean;
  ovulation?: boolean;
  phase?: Phase;
};

export type PhaseInfo = {
  label: string;
  shortAdvice: string;
  /** One neutral, non-medical line for the Today phase card. */
  tip: string;
};
