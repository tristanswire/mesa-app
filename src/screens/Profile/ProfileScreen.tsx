import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Constants from 'expo-constants';
import { StatusBar } from 'expo-status-bar';
import { ChefHat } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { Linking, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CAPSULE_NAV_CLEARANCE } from '../../components/CapsuleNav';
import { SectionLabel } from '../../components/SectionLabel';
import { SettingRow } from '../../components/SettingRow';
import { Skeleton } from '../../components/Skeleton';
import { Text } from '../../components/Text';
import { writeRecipesExportFile } from '../../data/export';
import { useProfileStats, useRecipesList, useUserPreferences } from '../../data/hooks';
import {
  setShowRatingPrompt,
  setTimerSoundEnabled,
  type CookingFrequency,
  type SkillLevel,
} from '../../data/preferences';
import { PRIVACY_POLICY_URL, SUPPORT_EMAIL } from '../../lib/constants';
import { nameInitial } from '../../lib/greeting';
import type { MainStackParamList } from '../../navigation/types';
import { colors, radii, spacing } from '../../theme';

type Nav = NativeStackNavigationProp<MainStackParamList>;

// The name comes from preferences (set in onboarding or by tapping it here).
// The tagline is still fixed — Phase 3.10 will pull it from auth/profile.
const PROFILE_TAGLINE = 'Home cook';

const FREQUENCY_LABELS: Record<CookingFrequency, string> = {
  '1-2x': '1-2x a week',
  '3-5x': '3-5x a week',
  'every-day': 'Every day',
};

const SKILL_LABELS: Record<SkillLevel, string> = {
  weeknight: 'Weeknight cook',
  enthusiast: 'Enthusiast',
  pro: 'Pro',
};

export function ProfileScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const stats = useProfileStats();
  // Library size, from the same list Home's "N recipes" reads, so the two
  // screens can't disagree. (The old "Recipes" stat counted distinct recipes
  // cooked, which read as the library size and showed 3 beside Home's 9.)
  const { data: library, ready: libraryReady } = useRecipesList();
  const { data: prefs, refresh: refreshPrefs } = useUserPreferences();
  const displayName = prefs?.displayName ?? null;
  const initial = nameInitial(displayName);
  const [exporting, setExporting] = useState(false);
  const [exportFailed, setExportFailed] = useState(false);
  const hasRecipes = library.length > 0;

  // Build the Markdown backup, write it to the cache directory and hand the
  // file to the iOS share sheet (Save to Files, AirDrop, Mail, ...). Dismissing
  // the sheet is not an error.
  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    setExportFailed(false);
    try {
      const { uri } = await writeRecipesExportFile();
      await Share.share({ url: uri });
    } catch (e) {
      console.error('[profile] recipe export failed', e);
      setExportFailed(true);
    } finally {
      setExporting(false);
    }
  };

  // Refresh prefs whenever Profile regains focus — covers returning from any
  // of the four edit screens.
  useFocusEffect(
    useCallback(() => {
      refreshPrefs();
    }, [refreshPrefs]),
  );

  const dietaryDisplay =
    prefs == null
      ? '—'
      : prefs.dietaryPreferences.length === 0
        ? 'None'
        : prefs.dietaryPreferences.join(', ');

  return (
    <>
      <StatusBar style="dark" />
      <ScrollView
        style={styles.root}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: insets.top + spacing.lg,
            paddingBottom: insets.bottom + CAPSULE_NAV_CLEARANCE,
          },
        ]}
      >
        {/* ── Profile header ───────────────────────────────────────── */}
        <View style={styles.headerBlock}>
          {/* Initial when there's a name, a chef hat when there isn't — the
              same avatar as Home's header. */}
          <View style={styles.avatar}>
            {initial ? (
              <Text role="headline" color="pine" style={styles.avatarInitial}>{initial}</Text>
            ) : prefs !== null ? (
              <ChefHat size={28} color={colors.pine} strokeWidth={1.5} />
            ) : null}
          </View>
          <View style={{ height: spacing.md }} />
          {/* The name is the edit control: tap to change it, or to add one. */}
          <Pressable
            onPress={() => navigation.navigate('DisplayName')}
            accessibilityRole="button"
            accessibilityLabel={displayName ? `${displayName}. Edit your name` : 'Add your name'}
            hitSlop={8}
            style={({ pressed }) => [styles.namePressable, pressed && { opacity: 0.6 }]}
          >
            {displayName ? (
              <Text role="headline" align="center" numberOfLines={1}>{displayName}</Text>
            ) : prefs !== null ? (
              <Text role="headline" color="oliveDark" align="center" numberOfLines={1}>
                Add your name
              </Text>
            ) : (
              // Reserve the line while preferences load, so the header doesn't jump.
              <Text role="headline" align="center">{' '}</Text>
            )}
          </Pressable>
          <View style={{ height: spacing.xs }} />
          <Text role="caption" color="oliveDark" align="center">{PROFILE_TAGLINE}</Text>
        </View>

        {/* ── Stats row ────────────────────────────────────────────── */}
        <View style={{ height: spacing.xl }} />
        <View style={styles.statsContainer}>
          <View style={styles.statCol}>
            {libraryReady ? (
              <Text role="headline" align="center" style={styles.statNumber}>
                {String(library.length)}
              </Text>
            ) : (
              <View style={styles.statSkeleton}>
                <Skeleton height={28} width={40} />
              </View>
            )}
            <Text role="caption" color="oliveDark" align="center">Recipes</Text>
          </View>

          <View style={styles.statDivider} />

          <View style={styles.statCol}>
            {stats.ready ? (
              <Text role="headline" align="center" style={styles.statNumber}>
                {String(stats.uniqueRecipes)}
              </Text>
            ) : (
              <View style={styles.statSkeleton}>
                <Skeleton height={28} width={40} />
              </View>
            )}
            {/* Was a hardcoded "0 Collections" for a feature that doesn't exist. */}
            <Text role="caption" color="oliveDark" align="center">Cooked</Text>
          </View>

          <View style={styles.statDivider} />

          <View style={styles.statCol}>
            {stats.ready ? (
              <Text role="headline" align="center" style={styles.statNumber}>
                {String(stats.cooksThisWeek)}
              </Text>
            ) : (
              <View style={styles.statSkeleton}>
                <Skeleton height={28} width={40} />
              </View>
            )}
            <Text role="caption" color="oliveDark" align="center">This week</Text>
          </View>
        </View>

        {/* ── PREFERENCES ─────────────────────────────────────────── */}
        <View style={{ height: spacing.xl }} />
        <View style={styles.paddingH}>
          <SectionLabel>PREFERENCES</SectionLabel>
        </View>
        <View style={{ height: spacing.md }} />
        <View style={styles.paddingH}>
          <SettingRow
            label="Cooking frequency"
            valueText={prefs?.cookingFrequency ? FREQUENCY_LABELS[prefs.cookingFrequency] : 'Not set'}
            onPress={() => navigation.navigate('CookingFrequency')}
          />
          <SettingRow
            label="Dietary preferences"
            valueText={dietaryDisplay}
            onPress={() => navigation.navigate('DietaryPreferences')}
          />
          <SettingRow
            label="Skill level"
            valueText={prefs?.skillLevel ? SKILL_LABELS[prefs.skillLevel] : 'Not set'}
            onPress={() => navigation.navigate('SkillLevel')}
          />
          <SettingRow
            label="Default serving size"
            valueText={`${prefs?.defaultServingSize ?? 4} servings`}
            onPress={() => navigation.navigate('DefaultServingSize')}
          />
          <SettingRow
            variant="toggle"
            label="Timer sound"
            value={prefs?.timerSoundEnabled ?? true}
            onValueChange={async (next) => {
              try {
                await setTimerSoundEnabled(next);
                refreshPrefs();
              } catch (e) {
                console.error('[profile] timer sound save failed', e);
              }
            }}
          />
          <SettingRow
            variant="toggle"
            label="Show rating prompt after cooking"
            value={prefs?.showRatingPrompt ?? true}
            onValueChange={async (next) => {
              try {
                await setShowRatingPrompt(next);
                refreshPrefs();
              } catch (e) {
                console.error('[profile] show rating prompt save failed', e);
              }
            }}
            isLast
          />
        </View>

        {/* ── YOUR DATA ───────────────────────────────────────────── */}
        <View style={{ height: spacing.xl }} />
        <View style={styles.paddingH}>
          <SectionLabel>YOUR DATA</SectionLabel>
        </View>
        <View style={{ height: spacing.md }} />
        <View style={styles.paddingH}>
          <Text role="caption" color="oliveDark">
            Your recipes are stored on this iPhone. Deleting the app deletes them. Export a backup
            anytime.
          </Text>
          <SettingRow
            label={exporting ? 'Preparing export…' : 'Export recipes'}
            onPress={handleExport}
            disabled={!hasRecipes || exporting}
            isLast
          />
          {!hasRecipes && libraryReady && (
            <Text role="caption" color="oliveDark">
              Import a recipe to export a backup.
            </Text>
          )}
          {exportFailed && (
            <Text role="caption" color="terracotta">
              Couldn&apos;t export your recipes. Please try again.
            </Text>
          )}
        </View>

        {/* ── ACCOUNT ─────────────────────────────────────────────── */}
        <View style={{ height: spacing.xl }} />
        <View style={styles.paddingH}>
          <SectionLabel>ACCOUNT</SectionLabel>
        </View>
        <View style={{ height: spacing.md }} />
        <View style={styles.paddingH}>
          <SettingRow
            label="Contact support"
            onPress={() => {
              const url = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Mesa support')}`;
              Linking.openURL(url).catch((e) =>
                console.error('[profile] failed to open mail composer', e),
              );
            }}
          />
          <SettingRow
            label="Privacy policy"
            onPress={() => {
              Linking.openURL(PRIVACY_POLICY_URL).catch((e) =>
                console.error('[profile] failed to open privacy policy', e),
              );
            }}
            isLast
          />
        </View>

        {/* App version, for support emails and TestFlight feedback. */}
        <View style={{ height: spacing.lg }} />
        <Text role="caption" color="oliveDark" align="center">
          {`Mesa ${Constants.expoConfig?.version ?? ''}${
            Constants.expoConfig?.ios?.buildNumber ? ` (${Constants.expoConfig.ios.buildNumber})` : ''
          }`}
        </Text>

        {/* ── Debug links — dev builds only; route stays registered ── */}
        {__DEV__ && (
          <>
            <View style={{ height: spacing.lg }} />
            <Pressable
              onPress={() => navigation.navigate('Showcase')}
              style={({ pressed }) => [styles.centerLink, pressed && { opacity: 0.6 }]}
            >
              <Text role="caption" color="oliveDark" align="center">Component Showcase</Text>
            </Pressable>
          </>
        )}
      </ScrollView>
      {/* Keeps the name and stats from scrolling under the clock. */}
      <View pointerEvents="none" style={[styles.statusBackdrop, { height: insets.top }]} />
    </>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.cream,
  },
  statusBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.cream,
  },
  scrollContent: {
    paddingHorizontal: 0,
  },
  paddingH: {
    paddingHorizontal: spacing.lg,
  },
  // ── Header ──────────────────────────────────────────────────────────
  headerBlock: {
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
  },
  // Full-width tap target for the name, at least 44pt tall.
  namePressable: {
    minHeight: 44,
    minWidth: 160,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarInitial: {
    fontFamily: 'Inter_700Bold',
    fontWeight: '700',
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.oat,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // ── Stats ───────────────────────────────────────────────────────────
  statsContainer: {
    flexDirection: 'row',
    backgroundColor: colors.oat,
    borderRadius: radii.lg,
    paddingVertical: spacing.base,
    marginHorizontal: spacing.lg,
  },
  statCol: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  statNumber: {
    fontWeight: '700',
  },
  // Match the headline's vertical footprint so the row doesn't shift
  // when real numbers replace the skeleton.
  statSkeleton: {
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statDivider: {
    width: 1,
    alignSelf: 'stretch',
    backgroundColor: 'rgba(31, 28, 25, 0.1)',
  },
  // ── Links ───────────────────────────────────────────────────────────
  centerLink: {
    alignItems: 'center',
    paddingVertical: spacing.xs,
  },
});
