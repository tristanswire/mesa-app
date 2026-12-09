import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import {
  CookingFrequencyScreen,
  CookModeScreen,
  DefaultServingSizeScreen,
  DietaryPreferencesScreen,
  DisplayNameScreen,
  EditRecipeScreen,
  ImportScreen,
  ManualImportScreen,
  PostCookScreen,
  PrepModeScreen,
  RecipeDetailScreen,
  ShowcaseScreen,
  SkillLevelScreen,
} from '../screens';
import { TabNavigator } from './TabNavigator';
import type { MainStackParamList } from './types';

const Stack = createNativeStackNavigator<MainStackParamList>();

export function MainNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      {/* Tab root — tab bar visible only inside here */}
      <Stack.Screen name="Tabs" component={TabNavigator} />

      {/* Pushed full-screen routes — tab bar hidden */}
      <Stack.Screen name="RecipeDetail" component={RecipeDetailScreen} />
      <Stack.Screen name="PrepMode" component={PrepModeScreen} />
      <Stack.Screen name="CookMode" component={CookModeScreen} />
      {/* The cook is finished: no swipe back into Cook Mode. "Done" resets to Home. */}
      <Stack.Screen name="PostCook" component={PostCookScreen} options={{ gestureEnabled: false }} />
      {/* Dev-only component gallery: not registered at all in release builds,
          so there is no route to reach it by (MESA-002). */}
      {__DEV__ && <Stack.Screen name="Showcase" component={ShowcaseScreen} />}

      {/* Profile preference edit screens */}
      <Stack.Screen name="CookingFrequency" component={CookingFrequencyScreen} />
      <Stack.Screen name="DietaryPreferences" component={DietaryPreferencesScreen} />
      <Stack.Screen name="SkillLevel" component={SkillLevelScreen} />
      <Stack.Screen name="DefaultServingSize" component={DefaultServingSizeScreen} />
      <Stack.Screen name="DisplayName" component={DisplayNameScreen} />

      {/* Modal — slides up from bottom, no tab bar */}
      <Stack.Screen
        name="Import"
        component={ImportScreen}
        options={{ presentation: 'modal' }}
      />
      {/* Edit Recipe: a sheet, so Cancel / Save read as a form over the recipe */}
      <Stack.Screen
        name="EditRecipe"
        component={EditRecipeScreen}
        options={{ presentation: 'modal' }}
      />
      {/* Pushed on top of the Import modal, so Back returns to the mode picker */}
      <Stack.Screen name="ManualImport" component={ManualImportScreen} />
    </Stack.Navigator>
  );
}
