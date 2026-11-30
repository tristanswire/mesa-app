import type { NavigatorScreenParams } from '@react-navigation/native';
import type { BankFilterKey } from '../lib/bankFilters';

export type RootStackParamList = {
  Main: undefined;
  Onboarding: undefined;
};

export type MainStackParamList = {
  // Nested params so callers can pop back to a specific tab —
  // e.g. RecipeDetail returning to the library after a delete.
  Tabs: NavigatorScreenParams<TabsParamList> | undefined;
  RecipeDetail: { recipeId: string };
  EditRecipe: { recipeId: string };
  // `scale` is the session-only serving multiplier set on Recipe Detail. It
  // rides the navigation params through the cook flow and is never persisted;
  // leaving the recipe drops it. Absent means 1x.
  PrepMode: { recipeId: string; scale?: number };
  CookMode: { recipeId: string; stepIndex?: number; scale?: number };
  // `theme` carries Cook Mode's light/dark choice so finishing a dark cook
  // doesn't flash to a light Post-Cook. Absent means follow the system.
  PostCook: { recipeId: string; cookId: string; scale?: number; theme?: 'dark' | 'light' };
  Import: { prefilledUrl?: string } | undefined;
  ManualImport: undefined;
  Showcase: undefined;
  CookingFrequency: undefined;
  DietaryPreferences: undefined;
  SkillLevel: undefined;
  DefaultServingSize: undefined;
  DisplayName: undefined;
};

export type TabsParamList = {
  Home: undefined;
  // Home's search bar, chips, and bank tiles link in here. `request` is a
  // fresh value per tap (Date.now()) so repeating the same shortcut re-applies
  // it after the user has changed filters by hand.
  Recipes:
    | { filter?: BankFilterKey; focusSearch?: boolean; request: number }
    | undefined;
  Profile: undefined;
};

export type OnboardingStackParamList = {
  ValueProp: undefined;
  AhaMoment: undefined;
  Preferences: undefined;
};

// Augment the global RootParamList so useNavigation() is typed throughout the app
declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}
