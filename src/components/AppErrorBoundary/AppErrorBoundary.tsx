import * as Sentry from '@sentry/react-native';
import { reloadAppAsync } from 'expo';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radii, spacing } from '../../theme';

/**
 * Top-level error boundary. A render error anywhere below lands here instead of
 * a white screen: it is reported to Sentry (when Sentry is enabled) and the
 * user sees a calm screen with one way forward.
 *
 * The fallback uses plain React Native primitives and theme constants only, so
 * it still draws if the failure was in one of Mesa's own components. Inter is
 * named but not required; iOS substitutes the system font if it never loaded.
 */
export function AppErrorBoundary({ children }: { children: React.ReactNode }) {
  return <Sentry.ErrorBoundary fallback={() => <ErrorFallback />}>{children}</Sentry.ErrorBoundary>;
}

function ErrorFallback() {
  const [reloadFailed, setReloadFailed] = useState(false);

  const handleRestart = async () => {
    try {
      // Reloads the JS bundle in release builds too. If it can't (it throws),
      // fall back to asking the user to do it by hand.
      await reloadAppAsync('AppErrorBoundary');
    } catch (e) {
      console.error('[app] reload failed', e);
      setReloadFailed(true);
    }
  };

  return (
    <View style={styles.root}>
      <Text style={styles.headline}>Something went wrong.</Text>
      <Text style={styles.body}>
        {reloadFailed
          ? 'Please close Mesa and open it again.'
          : 'Restart Mesa to pick up where you left off.'}
      </Text>
      {!reloadFailed && (
        <Pressable
          onPress={handleRestart}
          accessibilityRole="button"
          accessibilityLabel="Restart Mesa"
          style={({ pressed }) => [styles.button, pressed && styles.pressed]}
        >
          <Text style={styles.buttonLabel}>Restart Mesa</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.cream,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  headline: {
    fontFamily: 'Inter_600SemiBold',
    fontWeight: '600',
    fontSize: 24,
    lineHeight: 30,
    color: colors.ink,
    textAlign: 'center',
  },
  body: {
    marginTop: spacing.sm,
    fontFamily: 'Inter_400Regular',
    fontSize: 15,
    lineHeight: 22,
    color: colors.oliveDark,
    textAlign: 'center',
    maxWidth: 280,
  },
  button: {
    marginTop: spacing.xl,
    minHeight: 48,
    minWidth: 200,
    borderRadius: radii.md,
    backgroundColor: colors.terracotta,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  pressed: {
    opacity: 0.85,
  },
  buttonLabel: {
    fontFamily: 'Inter_600SemiBold',
    fontWeight: '600',
    fontSize: 16,
    color: colors.cream,
  },
});
