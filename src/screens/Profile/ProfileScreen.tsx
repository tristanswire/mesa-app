import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { StatusBar } from 'expo-status-bar';
import { ChevronRight, ExternalLink, Mail, Share as ShareIcon } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CAPSULE_NAV_CLEARANCE } from '../../components/CapsuleNav';
import { SegmentedControl, type SegmentOption } from '../../components/SegmentedControl';
import { SettingsRow } from '../../components/SettingsRow';
import { Text } from '../../components/Text';
import { writeRecipesExportFile } from '../../data/export';
import { useProfileStats, useRecipesList, useUserPreferences } from '../../data/hooks';
import { setMeasurementSystem, type MeasurementSystem } from '../../data/preferences';
import { formatVersionLine } from '../../lib/appVersion';
import { PRIVACY_POLICY_URL, SUPPORT_EMAIL } from '../../lib/constants';
import type { MainStackParamList } from '../../navigation/types';
import { colors } from '../../theme';
import { EditNameSheet } from './EditNameSheet';

type Nav = NativeStackNavigationProp<MainStackParamList>;

const SIDE = 20;

const UNIT_OPTIONS: SegmentOption<MeasurementSystem>[] = [
  { value: 'imperial', label: 'US', accessibilityLabel: 'US units' },
  { value: 'metric', label: 'Metric' },
];

/**
 * "Mesa 1.2.0 (14)", from the installed app (expo-application); app.json only
 * fills a missing value in development (lib/appVersion).
 */
function versionLine(): string {
  return formatVersionLine(
    { version: Application.nativeApplicationVersion, build: Application.nativeBuildVersion },
    { version: Constants.expoConfig?.version, build: Constants.expoConfig?.ios?.buildNumber },
    __DEV__,
  );
}

function SectionLabel({ children, first = false }: { children: string; first?: boolean }) {
  return (
    <Text role="flowLabel" color="mute" accessibilityRole="header" style={first ? styles.labelFirst : styles.label}>
      {children}
    </Text>
  );
}

function Stat({ value, label, ready }: { value: number; label: string; ready: boolean }) {
  return (
    <View
      style={styles.stat}
      accessible
      accessibilityLabel={ready ? `${value} ${label.toLowerCase()}` : `${label}, loading`}
    >
      {/* A blank number while loading keeps the row from jumping. */}
      <Text role="screenTitle" numberOfLines={1} adjustsFontSizeToFit>
        {ready ? String(value) : ' '}
      </Text>
      <Text role="listLabel" style={styles.statLabel}>
        {label}
      </Text>
    </View>
  );
}

export function ProfileScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const stats = useProfileStats();
  // Library size, from the same list the Recipes screen reads.
  const { data: library, ready: libraryReady } = useRecipesList();
  const { data: prefs, refresh: refreshPrefs } = useUserPreferences();
  const displayName = prefs?.displayName ?? null;
  const hasRecipes = library.length > 0;

  const [nameOpen, setNameOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportFailed, setExportFailed] = useState(false);

  // Default units, shown at once on a tap and saved behind it.
  const [units, setUnits] = useState<MeasurementSystem>('imperial');
  useEffect(() => {
    if (prefs) setUnits(prefs.measurementSystem);
  }, [prefs]);
  const changeUnits = (next: MeasurementSystem) => {
    setUnits(next);
    setMeasurementSystem(next)
      .then(refreshPrefs)
      .catch((e) => console.error('[profile] default units save failed', e instanceof Error ? e.name : typeof e));
  };

  // Tabs stay mounted: re-read preferences whenever Profile regains focus.
  useFocusEffect(
    useCallback(() => {
      refreshPrefs();
    }, [refreshPrefs]),
  );

  // Build the Markdown backup, write it to the cache directory and hand the
  // file to the iOS share sheet. Dismissing the sheet is not an error.
  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    setExportFailed(false);
    try {
      const { uri } = await writeRecipesExportFile();
      await Share.share({ url: uri });
    } catch (e) {
      console.error('[profile] recipe export failed', e instanceof Error ? e.name : typeof e);
      setExportFailed(true);
    } finally {
      setExporting(false);
    }
  };

  const openPrivacy = () => {
    Linking.openURL(PRIVACY_POLICY_URL).catch((e) =>
      console.error('[profile] failed to open privacy policy', e instanceof Error ? e.name : typeof e),
    );
  };

  const contactSupport = () => {
    const url = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Mesa support')}`;
    Linking.openURL(url).catch((e) =>
      console.error('[profile] failed to open mail composer', e instanceof Error ? e.name : typeof e),
    );
  };

  return (
    <>
      <StatusBar style="dark" />
      <ScrollView
        style={styles.root}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: insets.top + 15,
          paddingHorizontal: SIDE,
          // Scrolls under the floating nav; the last line clears it.
          paddingBottom: insets.bottom + CAPSULE_NAV_CLEARANCE,
        }}
      >
        <Text role="screenTitle" accessibilityRole="header">
          Profile
        </Text>

        {/* ── Stats ─────────────────────────────────────────────── */}
        <View style={styles.stats}>
          <Stat value={library.length} label="Recipes" ready={libraryReady} />
          {/* Distinct recipes cooked at least once, not total cooks. */}
          <Stat value={stats.uniqueRecipes} label="Cooked" ready={stats.ready} />
        </View>

        {/* ── YOU ───────────────────────────────────────────────── */}
        <SectionLabel first>You</SectionLabel>
        <View style={styles.rows}>
          <SettingsRow
            label="Name"
            value={prefs === null ? undefined : displayName ?? 'Add'}
            icon={displayName ? ChevronRight : undefined}
            onPress={() => setNameOpen(true)}
            accessibilityLabel={displayName ? `Name, ${displayName}` : 'Name, add your first name'}
            accessibilityHint="Opens the name editor"
            last
          />
        </View>

        {/* ── COOKING ───────────────────────────────────────────── */}
        <SectionLabel>Cooking</SectionLabel>
        <View style={styles.rows}>
          <SettingsRow
            label="Default units"
            accessory={
              <View style={styles.unitsControl}>
                <SegmentedControl
                  label="Default units"
                  hideLabel
                  size="sm"
                  options={UNIT_OPTIONS}
                  value={units}
                  onChange={changeUnits}
                />
              </View>
            }
            last
          />
        </View>

        {/* ── YOUR DATA ─────────────────────────────────────────── */}
        <SectionLabel>Your data</SectionLabel>
        <Text role="helper" style={styles.caption}>
          Your recipes are stored on this iPhone. Deleting the app deletes them.
        </Text>
        <View style={styles.exportRows}>
          <SettingsRow
            label={exporting ? 'Preparing export…' : 'Export recipes'}
            icon={ShareIcon}
            onPress={handleExport}
            disabled={!hasRecipes || exporting}
            accessibilityLabel="Export recipes"
            accessibilityHint={hasRecipes ? 'Shares a Markdown file of all your recipes' : 'Import a recipe first'}
            last
          />
        </View>
        {!hasRecipes && libraryReady && (
          <Text role="helper" style={styles.rowNote}>
            Import a recipe to export a backup.
          </Text>
        )}
        {exportFailed && (
          <Text role="helper" color="terracotta" style={styles.rowNote}>
            Couldn&apos;t export your recipes. Please try again.
          </Text>
        )}

        {/* ── ABOUT ─────────────────────────────────────────────── */}
        <SectionLabel>About</SectionLabel>
        <View style={styles.rows}>
          <SettingsRow
            label="Privacy policy"
            icon={ExternalLink}
            onPress={openPrivacy}
            accessibilityHint="Opens in your browser"
          />
          <SettingsRow
            label="Contact support"
            icon={Mail}
            onPress={contactSupport}
            accessibilityHint={`Starts an email to ${SUPPORT_EMAIL}`}
            last
          />
        </View>

        <Text role="caption" style={styles.version}>
          {versionLine()}
        </Text>

        {/* ── Development builds only ───────────────────────────── */}
        {__DEV__ && (
          <View style={styles.debug}>
            <Pressable
              onPress={() => navigation.getParent()?.getParent()?.navigate('Onboarding')}
              accessibilityRole="button"
              style={({ pressed }) => [styles.debugLink, pressed && styles.pressed]}
            >
              <Text role="caption">Open Onboarding (debug)</Text>
            </Pressable>
            <Pressable
              onPress={() => navigation.navigate('Showcase')}
              accessibilityRole="button"
              style={({ pressed }) => [styles.debugLink, pressed && styles.pressed]}
            >
              <Text role="caption">Component Showcase (debug)</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>

      {/* Keeps content from scrolling under the clock. */}
      <View pointerEvents="none" style={[styles.statusBackdrop, { height: insets.top }]} />

      <EditNameSheet
        open={nameOpen}
        name={displayName}
        onClose={() => setNameOpen(false)}
        onSaved={refreshPrefs}
      />
    </>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.cream,
  },
  stats: {
    marginTop: 24,
    borderTopWidth: 1.5,
    borderTopColor: colors.ink,
    paddingTop: 18,
    flexDirection: 'row',
    gap: 16,
  },
  stat: {
    flex: 1,
  },
  statLabel: {
    marginTop: 6,
  },
  labelFirst: {
    marginTop: 24,
  },
  label: {
    marginTop: 22,
  },
  rows: {
    marginTop: 8,
  },
  caption: {
    marginTop: 8,
  },
  exportRows: {
    marginTop: 10,
  },
  rowNote: {
    marginTop: 8,
  },
  unitsControl: {
    marginLeft: 'auto',
  },
  version: {
    marginTop: 14,
  },
  debug: {
    marginTop: 14,
    alignItems: 'flex-start',
  },
  debugLink: {
    minHeight: 44,
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.6,
  },
  statusBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.cream,
  },
});
