// Account rules: username format, the auth/onboarding gate, onboarding answers → profile fields.
// Pure TS (CLAUDE.md): no React, no Supabase, no clock (callers pass `nowIso` / `currentYear`).
import { z } from 'zod';

// ---------------------------------------------------------------------------
// Username
// ---------------------------------------------------------------------------

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;
export const USERNAME_PATTERN = /^[a-z0-9_.]+$/;

/** Trims and lowercases, then checks length and characters (mirrors the DB check). */
export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(USERNAME_MIN, { message: `At least ${USERNAME_MIN} characters` })
  .max(USERNAME_MAX, { message: `At most ${USERNAME_MAX} characters` })
  .regex(USERNAME_PATTERN, { message: 'Only letters, numbers, _ and .' });

export type UsernameCheck = { ok: true; value: string } | { ok: false; message: string };

/** Normalised username, or the first friendly error. */
export function checkUsername(raw: string): UsernameCheck {
  const parsed = usernameSchema.safeParse(raw);
  if (parsed.success) return { ok: true, value: parsed.data };
  return { ok: false, message: parsed.error.issues[0]?.message ?? 'Invalid username' };
}

// ---------------------------------------------------------------------------
// Gate: which part of the app a user may see.
// ---------------------------------------------------------------------------

export type Gate = 'loading' | 'auth' | 'username' | 'onboarding' | 'app';

export interface GateProfile {
  username: string | null;
  onboarded_at: string | null;
}

export interface GateInput {
  sessionLoading: boolean;
  session: unknown | null;
  profileLoading: boolean;
  profile: GateProfile | null | undefined;
}

export function resolveGate({ sessionLoading, session, profileLoading, profile }: GateInput): Gate {
  if (sessionLoading) return 'loading';
  if (!session) return 'auth';
  if (profileLoading) return 'loading';
  // A missing row is treated like an empty profile: set_username creates it.
  if (!profile || !profile.username) return 'username';
  if (!profile.onboarded_at) return 'onboarding';
  return 'app';
}

// ---------------------------------------------------------------------------
// Onboarding options
// ---------------------------------------------------------------------------

export const DIET_FLAGS = [
  { id: 'vegetarian', label: 'Vegetarian' },
  { id: 'vegan', label: 'Vegan' },
  { id: 'pescatarian', label: 'Pescatarian' },
  { id: 'gluten_free', label: 'Gluten-free' },
  { id: 'dairy_free', label: 'Dairy-free' },
  { id: 'nut_free', label: 'Nut-free' },
  { id: 'halal', label: 'Halal' },
] as const;
export type DietFlag = (typeof DIET_FLAGS)[number]['id'];

export const GOALS = [
  { id: 'lose', label: 'Lose weight' },
  { id: 'maintain', label: 'Maintain' },
  { id: 'gain', label: 'Gain weight' },
] as const;
export type Goal = (typeof GOALS)[number]['id'];

export const ACTIVITY_LEVELS = [
  { id: 'sedentary', label: 'Mostly sitting' },
  { id: 'light', label: 'Lightly active' },
  { id: 'moderate', label: 'Moderately active' },
  { id: 'active', label: 'Active' },
  { id: 'very_active', label: 'Very active' },
] as const;
export type ActivityLevel = (typeof ACTIVITY_LEVELS)[number]['id'];

export const TRAINING_DAYS = [0, 1, 2, 3, 4, 5, 6, 7] as const;
export const DEFAULT_TRAINING_DAYS = 3;

// ---------------------------------------------------------------------------
// Body metrics: optional numeric text fields with sensible ranges.
// ---------------------------------------------------------------------------

export const HEIGHT_RANGE = { min: 100, max: 250 } as const;
export const WEIGHT_RANGE = { min: 30, max: 300 } as const;
export const MIN_AGE = 13;
export const OLDEST_BIRTH_YEAR = 1900;

export type NumberCheck = { ok: true; value: number | null } | { ok: false; message: string };

function checkNumber(
  raw: string,
  min: number,
  max: number,
  { integer, unit }: { integer: boolean; unit: string },
): NumberCheck {
  const text = raw.trim().replace(',', '.');
  if (text === '') return { ok: true, value: null };
  if (!/^\d+(\.\d+)?$/.test(text)) return { ok: false, message: 'Enter a number' };
  const value = Number(text);
  if (integer && !Number.isInteger(value)) return { ok: false, message: 'Enter a whole number' };
  if (value < min || value > max) {
    return { ok: false, message: `Enter ${min}–${max}${unit ? ` ${unit}` : ''}` };
  }
  return { ok: true, value };
}

export function checkHeightCm(raw: string): NumberCheck {
  return checkNumber(raw, HEIGHT_RANGE.min, HEIGHT_RANGE.max, { integer: false, unit: 'cm' });
}

export function checkWeightKg(raw: string): NumberCheck {
  return checkNumber(raw, WEIGHT_RANGE.min, WEIGHT_RANGE.max, { integer: false, unit: 'kg' });
}

export function checkBirthYear(raw: string, currentYear: number): NumberCheck {
  return checkNumber(raw, OLDEST_BIRTH_YEAR, currentYear - MIN_AGE, { integer: true, unit: '' });
}

// ---------------------------------------------------------------------------
// Onboarding answers → profile update
// ---------------------------------------------------------------------------

export interface OnboardingAnswers {
  cycleTracking: boolean | null;
  country: string | null;
  dietFlags: DietFlag[];
  goal: Goal | null;
  activityLevel: ActivityLevel | null;
  heightCm: string;
  weightKg: string;
  birthYear: string;
  trainingDays: number;
}

export interface OnboardingProfileUpdate {
  cycle_tracking: boolean;
  country: string | null;
  diet_flags: DietFlag[];
  goal: Goal | null;
  activity_level: ActivityLevel | null;
  height_cm: number | null;
  weight_kg: number | null;
  birth_year: number | null;
  training_days_per_week: number;
  onboarded_at: string;
}

/** Builds the single profile update that finishes onboarding. Throws on invalid numbers. */
export function onboardingToProfileUpdate(
  a: OnboardingAnswers,
  { nowIso, currentYear }: { nowIso: string; currentYear: number },
): OnboardingProfileUpdate {
  const height = checkHeightCm(a.heightCm);
  const weight = checkWeightKg(a.weightKg);
  const birth = checkBirthYear(a.birthYear, currentYear);
  for (const c of [height, weight, birth]) if (!c.ok) throw new Error(c.message);
  const value = (c: NumberCheck) => (c.ok ? c.value : null);
  return {
    cycle_tracking: a.cycleTracking ?? false,
    country: a.country,
    diet_flags: a.dietFlags,
    goal: a.goal,
    activity_level: a.activityLevel,
    height_cm: value(height),
    weight_kg: value(weight),
    birth_year: value(birth),
    training_days_per_week: a.trainingDays,
    onboarded_at: nowIso,
  };
}

/** Onboarding screens: cycle tracking, country, diet, goal and body, training days. */
export const ONBOARDING_STEP_COUNT = 5;

/**
 * Whether onboarding step `step` (1-based) may be shown: every earlier required answer is present.
 * Answers live in memory, so after a reload later steps send the user back to step 1.
 */
export function onboardingStepAllowed(step: number, a: OnboardingAnswers): boolean {
  if (step <= 1) return true;
  if (a.cycleTracking === null) return false;
  if (step === 2) return true;
  return a.country !== null;
}
