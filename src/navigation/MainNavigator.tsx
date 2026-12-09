import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import {
  CookModeScreen,
  EditRecipeScreen,
  ImportScreen,
  PostCookScreen,
  PrepModeScreen,
  RecipeDetailScreen,
  ShowcaseScreen,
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

      {/* Import: a transparent modal over the current screen. It draws its
          own scrim, bottom sheet and loading card, and animates them itself. */}
      <Stack.Screen
        name="Import"
        component={ImportScreen}
        options={{ presentation: 'transparentModal', animation: 'none', gestureEnabled: false }}
      />
      {/* Edit Recipe: a sheet, so Cancel / Save read as a form over the recipe */}
      <Stack.Screen
        name="EditRecipe"
        component={EditRecipeScreen}
        options={{ presentation: 'modal' }}
      />
    </Stack.Navigator>
  );
}
