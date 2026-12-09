import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { OnboardingAmountsScreen, OnboardingNameScreen, OnboardingWelcomeScreen } from '../screens';
import { colors } from '../theme';
import type { OnboardingStackParamList } from './types';

const Stack = createNativeStackNavigator<OnboardingStackParamList>();

/** First launch: Welcome, Amounts in the steps, First name. Then Home. */
export function OnboardingNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.cream } }}>
      <Stack.Screen name="Welcome" component={OnboardingWelcomeScreen} />
      <Stack.Screen name="Amounts" component={OnboardingAmountsScreen} />
      <Stack.Screen name="Name" component={OnboardingNameScreen} />
    </Stack.Navigator>
  );
}
