import type { EquipmentTier, Intensity, TrainingLevel } from '@/domain/training';

export const INTENSITY_LABELS: Record<Intensity, string> = {
  light: 'Light',
  moderate: 'Moderate',
  hard: 'Hard',
};

export const LEVEL_LABELS: Record<TrainingLevel, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
};

export const EQUIPMENT_TIER_LABELS: Record<EquipmentTier, string> = {
  full_gym: 'Full gym',
  dumbbells: 'Dumbbells',
  bodyweight: 'Bodyweight',
};

/** Dataset equipment values in the library filter, in display order. */
export const DATASET_EQUIPMENT = [
  'body only',
  'dumbbell',
  'barbell',
  'kettlebells',
  'cable',
  'machine',
  'bands',
  'e-z curl bar',
  'medicine ball',
  'exercise ball',
  'foam roll',
  'other',
] as const;

/** "body only" → "Body only", "e-z curl bar" → "E-Z curl bar". */
export function equipmentLabel(value: string | null): string {
  if (!value) return 'None';
  if (value === 'e-z curl bar') return 'E-Z curl bar';
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function capitalize(value: string): string {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : value;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-12-16" → "Wed 16 Dec" (pure string maths, no time zone). */
export function shortDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  // Zeller-free weekday: days since 1970-01-01 (a Thursday).
  const utc = Date.UTC(y, m - 1, d) / 86_400_000;
  const weekday = WEEKDAYS[(((utc + 3) % 7) + 7) % 7];
  return `${weekday} ${d} ${MONTHS[m - 1]}`;
}

export function weekdayShort(iso: string): string {
  return shortDate(iso).split(' ')[0];
}

/** "1 h 5 min" / "42 min". */
export function durationLabel(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}
