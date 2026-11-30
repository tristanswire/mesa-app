import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from '@expo-google-fonts/inter';
import { NavigationContainer } from '@react-navigation/native';
import * as Sentry from '@sentry/react-native';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppErrorBoundary } from './src/components/AppErrorBoundary';
import { sweepOrphanRecipePhotos } from './src/data/recipes';
import { ensureGuestUser } from './src/data/user';
import { useDatabaseMigrations } from './src/db/migrate';
import { linking } from './src/navigation/linking';
import { initSentry } from './src/monitoring/sentry';
import { RootNavigator } from './src/navigation/RootNavigator';
import { colors } from './src/theme';

// Before anything renders, so startup errors are caught too. A no-op in dev
// builds and whenever EXPO_PUBLIC_SENTRY_DSN is missing.
initSentry();

function AppContent() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  const { success: migrationsReady, error: migrationsError } = useDatabaseMigrations();
  const [userReady, setUserReady] = useState(false);

  useEffect(() => {
    if (!migrationsReady) return;
    (async () => {
      await ensureGuestUser();
      setUserReady(true);
    })();
  }, [migrationsReady]);

  // Reclaim photos whose recipe is gone. Fire-and-forget and once per launch —
  // `userReady` only ever flips false → true — since nothing on screen waits
  // on it and a failure is purely cosmetic.
  useEffect(() => {
    if (!userReady) return;
    sweepOrphanRecipePhotos().catch((e) =>
      console.error('[app] orphan photo sweep failed', e),
    );
  }, [userReady]);

  if (migrationsError) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.cream,
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
        }}
      >
        <Text style={{ textAlign: 'center' }}>{`Database error: ${migrationsError.message}`}</Text>
      </View>
    );
  }

  if (!fontsLoaded || !migrationsReady || !userReady) {
    return <View style={{ flex: 1, backgroundColor: colors.cream }} />;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <NavigationContainer linking={linking}>
          <RootNavigator />
          <StatusBar style="auto" />
        </NavigationContainer>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function App() {
  return (
    <AppErrorBoundary>
      <AppContent />
    </AppErrorBoundary>
  );
}

export default Sentry.wrap(App);
