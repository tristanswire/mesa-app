import { eq } from 'drizzle-orm';
import { db } from '../db/client';
import { userPreferences } from '../db/schema';
import { normalizeDisplayName } from '../lib/greeting';
import { getCurrentUserId } from './user';

export type CookingFrequency = '1-2x' | '3-5x' | 'every-day';
export type SkillLevel = 'weeknight' | 'enthusiast' | 'pro';
export type MeasurementSystem = 'imperial' | 'metric';
export type CookModeThemePreference = 'dark' | 'light';

export type UserPreferences = {
  cookingFrequency: CookingFrequency | null;
  dietaryPreferences: string[];
  skillLevel: SkillLevel | null;
  defaultServingSize: number;
  hasCompletedOnboarding: boolean;
  timerSoundEnabled: boolean;
  showRatingPrompt: boolean;
  measurementSystem: MeasurementSystem;
  /** First name for the Home greeting and avatars; null until the user adds one. */
  displayName: string | null;
  /** Cook Mode's remembered light/dark choice; null means never toggled (Pine dark). */
  cookModeTheme: CookModeThemePreference | null;
};

export type OnboardingResult = {
  cookingFrequency: CookingFrequency;
  dietaryPreferences: string[];
  skillLevel: SkillLevel;
  /** Optional. Blank or omitted leaves the name unset. */
  displayName?: string | null;
};

export async function getUserPreferences(): Promise<UserPreferences> {
  const userId = await getCurrentUserId();
  const result = await db
    .select()
    .from(userPreferences)
    .where(eq(userPreferences.userId, userId))
    .limit(1);

  if (result.length === 0) {
    return {
      cookingFrequency: null,
      dietaryPreferences: [],
      skillLevel: null,
      defaultServingSize: 4,
      hasCompletedOnboarding: false,
      timerSoundEnabled: true,
      showRatingPrompt: true,
      measurementSystem: 'imperial',
      displayName: null,
      cookModeTheme: null,
    };
  }

  const row = result[0];
  return {
    cookingFrequency: (row.cookingFrequency as CookingFrequency | null) ?? null,
    dietaryPreferences: parseDietaryPreferences(row.dietaryPreferences),
    skillLevel: (row.skillLevel as SkillLevel | null) ?? null,
    defaultServingSize: row.defaultServingSize ?? 4,
    hasCompletedOnboarding: row.hasCompletedOnboarding ?? false,
    timerSoundEnabled: row.timerSoundEnabled ?? true,
    showRatingPrompt: row.showRatingPrompt ?? true,
    measurementSystem:
      row.measurementSystem === 'metric' ? 'metric' : 'imperial',
    displayName: normalizeDisplayName(row.displayName),
    cookModeTheme: parseCookModeTheme(row.cookModeTheme),
  };
}

export async function hasCompletedOnboarding(): Promise<boolean> {
  const prefs = await getUserPreferences();
  return prefs.hasCompletedOnboarding;
}

export async function completeOnboarding(result: OnboardingResult): Promise<void> {
  const userId = await getCurrentUserId();
  const displayName = normalizeDisplayName(result.displayName);
  await db
    .update(userPreferences)
    .set({
      cookingFrequency: result.cookingFrequency,
      dietaryPreferences: JSON.stringify(result.dietaryPreferences),
      skillLevel: result.skillLevel,
      hasCompletedOnboarding: true,
      // Only touched when a name was given, so finishing onboarding can never
      // wipe one that was saved earlier.
      ...(displayName ? { displayName } : {}),
    })
    .where(eq(userPreferences.userId, userId));
}

/** The saved first name, or null when there isn't one. */
export async function getDisplayName(): Promise<string | null> {
  return (await getUserPreferences()).displayName;
}

/**
 * Save the first name. The value is trimmed and capped at 30 characters; a
 * blank value clears it. Returns what was actually stored.
 */
export async function setDisplayName(name: string | null): Promise<string | null> {
  const userId = await getCurrentUserId();
  const clean = normalizeDisplayName(name);
  await db
    .update(userPreferences)
    .set({ displayName: clean })
    .where(eq(userPreferences.userId, userId));
  return clean;
}

/** Cook Mode's saved theme, or null if the user has never switched it. */
export async function getCookModeTheme(): Promise<CookModeThemePreference | null> {
  return (await getUserPreferences()).cookModeTheme;
}

/** Remember the light/dark choice made in Cook Mode for the next cook. */
export async function setCookModeTheme(theme: CookModeThemePreference): Promise<void> {
  const userId = await getCurrentUserId();
  await db
    .update(userPreferences)
    .set({ cookModeTheme: theme })
    .where(eq(userPreferences.userId, userId));
}

export async function setTimerSoundEnabled(enabled: boolean): Promise<void> {
  const userId = await getCurrentUserId();
  await db
    .update(userPreferences)
    .set({ timerSoundEnabled: enabled })
    .where(eq(userPreferences.userId, userId));
}

export async function setShowRatingPrompt(enabled: boolean): Promise<void> {
  const userId = await getCurrentUserId();
  await db
    .update(userPreferences)
    .set({ showRatingPrompt: enabled })
    .where(eq(userPreferences.userId, userId));
}

export async function setCookingFrequency(value: CookingFrequency): Promise<void> {
  const userId = await getCurrentUserId();
  await db
    .update(userPreferences)
    .set({ cookingFrequency: value })
    .where(eq(userPreferences.userId, userId));
}

export async function setDietaryPreferences(values: string[]): Promise<void> {
  const userId = await getCurrentUserId();
  await db
    .update(userPreferences)
    .set({ dietaryPreferences: JSON.stringify(values) })
    .where(eq(userPreferences.userId, userId));
}

export async function setSkillLevel(value: SkillLevel): Promise<void> {
  const userId = await getCurrentUserId();
  await db
    .update(userPreferences)
    .set({ skillLevel: value })
    .where(eq(userPreferences.userId, userId));
}

export async function setDefaultServingSize(value: number): Promise<void> {
  const userId = await getCurrentUserId();
  await db
    .update(userPreferences)
    .set({ defaultServingSize: value })
    .where(eq(userPreferences.userId, userId));
}

export async function setMeasurementSystem(value: MeasurementSystem): Promise<void> {
  const userId = await getCurrentUserId();
  await db
    .update(userPreferences)
    .set({ measurementSystem: value })
    .where(eq(userPreferences.userId, userId));
}

function parseCookModeTheme(value: string | null): CookModeThemePreference | null {
  return value === 'dark' || value === 'light' ? value : null;
}

function parseDietaryPreferences(value: string | null): string[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
