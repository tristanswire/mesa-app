import type { NavigatorScreenParams } from '@react-navigation/native';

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
  // `theme` is no longer read: Post-Cook is always Cream, whichever theme the
  // cook used. Kept so existing callers and restored stacks still type-check.
  PostCook: { recipeId: string; cookId: string; scale?: number; theme?: 'dark' | 'light' };
  // `mode` presets the sheet from Home's first-run doors: `link` focuses the
  // URL field, `photo` opens the camera once the sheet is up. Absent means the
  // usual link-first sheet.
  Import: { prefilledUrl?: string; mode?: 'link' | 'photo' } | undefined;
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
  // Home's search button and "Browse all" door link in here. `request` is a
  // fresh value per tap (Date.now()), so a repeat tap still clears the search
  // (and refocuses it for the search button).
  Recipes: { focusSearch?: boolean; request: number } | undefined;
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
