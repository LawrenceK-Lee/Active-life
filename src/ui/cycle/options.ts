// Log sheet choices. Stored values are the ids; labels are display copy.
import type { Flow } from '@/domain/cycle';

export type Option<T extends string = string> = { id: T; label: string };

export const FLOW_OPTIONS: readonly Option<Flow>[] = [
  { id: 'none', label: 'None' },
  { id: 'spotting', label: 'Spotting' },
  { id: 'light', label: 'Light' },
  { id: 'medium', label: 'Medium' },
  { id: 'heavy', label: 'Heavy' },
];

export const SYMPTOM_OPTIONS: readonly Option[] = [
  { id: 'cramps', label: 'Cramps' },
  { id: 'headache', label: 'Headache' },
  { id: 'bloating', label: 'Bloating' },
  { id: 'back_pain', label: 'Back pain' },
  { id: 'acne', label: 'Acne' },
  { id: 'tender_breasts', label: 'Tender breasts' },
  { id: 'fatigue', label: 'Fatigue' },
  { id: 'nausea', label: 'Nausea' },
  { id: 'cravings', label: 'Cravings' },
  { id: 'insomnia', label: 'Insomnia' },
];

export const MOOD_OPTIONS: readonly Option[] = [
  { id: 'calm', label: 'Calm' },
  { id: 'happy', label: 'Happy' },
  { id: 'energetic', label: 'Energetic' },
  { id: 'tired', label: 'Tired' },
  { id: 'irritable', label: 'Irritable' },
  { id: 'anxious', label: 'Anxious' },
  { id: 'sad', label: 'Sad' },
  { id: 'sensitive', label: 'Sensitive' },
];
