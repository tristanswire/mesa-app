import { CommonActions, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { Camera, Images, Link, Pencil, X } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../../components/Button';
import { ClipboardBanner } from '../../components/ClipboardBanner';
import { IconButton } from '../../components/IconButton';
import { Input } from '../../components/Input';
import { Text } from '../../components/Text';
import {
  importRecipeFromPhoto,
  importRecipeFromUrl,
  type ImportResult,
} from '../../data/import';
import { extractUrl, useClipboardUrl } from '../../hooks/useClipboardUrl';
import { captureRecipePhoto, type PhotoSource } from '../../lib/photoImport';
import type { MainStackParamList } from '../../navigation/types';
import { colors, radii, spacing } from '../../theme';

type Nav = NativeStackNavigationProp<MainStackParamList>;
type Route = RouteProp<MainStackParamList, 'Import'>;

export function ImportScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<Route>();
  const insets = useSafeAreaInsets();

  const prefilledUrl = route.params?.prefilledUrl;
  // Home's first-run doors preset the sheet: Link focuses the URL field,
  // Photo opens the camera. Other entry points pass no mode.
  const mode = route.params?.mode;
  const [url, setUrl] = useState(prefilledUrl ?? '');

  // If prefilledUrl arrives after mount (re-entered the modal), seed the input.
  useEffect(() => {
    if (prefilledUrl) setUrl(prefilledUrl);
  }, [prefilledUrl]);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  // The hint under an error is mode-specific — "Try a different link" is wrong
  // advice for a photo that came back unreadable.
  const [importError, setImportError] = useState<{ message: string; hint: string } | null>(null);

  const { hasUrl: clipboardHasUrl, loaded: clipboardLoaded } = useClipboardUrl();
  const showBanner =
    clipboardLoaded && clipboardHasUrl && !bannerDismissed && !isImporting && !importError;

  /**
   * Shared landing for every import mode: same loading state, same error
   * surface, same navigation reset, so a photo import is indistinguishable
   * from a URL import once the request is in flight.
   */
  const runImport = async (importer: () => Promise<ImportResult>, errorHint: string) => {
    if (isImporting) return;
    setIsImporting(true);
    setImportError(null);
    const result = await importer();
    setIsImporting(false);
    if (result.success) {
      navigation.dispatch(
        CommonActions.reset({
          index: 1,
          routes: [
            { name: 'Tabs' },
            { name: 'RecipeDetail', params: { recipeId: result.recipeId } },
          ],
        })
      );
    } else {
      setImportError({ message: result.error, hint: errorHint });
    }
  };

  const handleImport = (urlToImport: string) => {
    if (!urlToImport.trim()) return;
    return runImport(() => importRecipeFromUrl(urlToImport.trim()), 'Try a different link.');
  };

  /**
   * Capture happens before the loading overlay goes up — the picker and the
   * permission prompt are their own modal UI, and a spinner behind them would
   * be both invisible and wrong if the user cancels.
   */
  const handlePhoto = async (source: PhotoSource) => {
    if (isImporting) return;
    const photo = await captureRecipePhoto(source);

    if (photo.status === 'cancelled') return;
    if (photo.status === 'error') {
      setImportError({ message: photo.message, hint: 'Try a clearer, well-lit shot.' });
      return;
    }

    await runImport(
      () => importRecipeFromPhoto(photo.base64),
      'Try a clearer, well-lit shot.',
    );
  };

  // The camera is its own modal, and iOS won't present it while this sheet is
  // still animating in, so wait for the open transition to finish. Once per
  // visit: cancelling the camera leaves the user on the full sheet.
  const photoPresetDone = useRef(false);
  useEffect(() => {
    if (mode !== 'photo') return;
    return navigation.addListener('transitionEnd', (e) => {
      if (e.data.closing || photoPresetDone.current) return;
      photoPresetDone.current = true;
      void handlePhoto('camera');
    });
  }, [mode, navigation]); // handlePhoto only reads state that is idle on open

  return (
    <>
      <StatusBar style="dark" />
      <View style={styles.root}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.scrollContent,
            { paddingTop: insets.top + spacing.md, paddingBottom: insets.bottom + spacing.xl },
          ]}
        >
          {/* ── Header row ───────────────────────────────────────────── */}
          <View style={styles.header}>
            <View style={styles.headerSide}>
              {/* Spacer balancing the close button so the title centers. */}
            </View>
            <Text role="body" style={styles.headerTitle}>Import a Recipe</Text>
            <View style={styles.headerSide}>
              {/* A sheet closes; it doesn't go "back". X on the trailing side
                  is the iOS sheet convention. */}
              <IconButton
                icon={X}
                onPress={() => navigation.goBack()}
                accessibilityLabel="Close import"
                size="md"
              />
            </View>
          </View>

          {/* ── Subheadline ──────────────────────────────────────────── */}
          <View style={{ height: spacing.base }} />
          <Text role="caption" color="mute" align="center" style={styles.subheadline}>
            Paste a link from any recipe site.
          </Text>

          {/* ── Clipboard banner ─────────────────────────────────────── */}
          {showBanner && (
            <View style={[styles.paddingH, { marginTop: spacing.lg }]}>
              <ClipboardBanner
                onPaste={(text) => {
                  const pasted = extractUrl(text);
                  setBannerDismissed(true);
                  if (pasted) {
                    setUrl(pasted);
                    void handleImport(pasted);
                  } else {
                    setImportError({
                      message: "That doesn't look like a link.",
                      hint: 'Copy the recipe page address and try again.',
                    });
                  }
                }}
                onDismiss={() => setBannerDismissed(true)}
              />
            </View>
          )}

          {/* ── URL input ────────────────────────────────────────────── */}
          <View style={[styles.paddingH, { marginTop: spacing.lg }]}>
            <Input
              value={url}
              onChangeText={setUrl}
              placeholder="Paste a recipe link…"
              icon={Link}
              keyboardType="url"
              returnKeyType="go"
              accessibilityLabel="Recipe URL"
              autoFocus={mode === 'link'}
            />
            <View style={{ height: spacing.md }} />
            <Button
              variant="primary"
              label="Import"
              onPress={() => handleImport(url)}
              disabled={!url.trim() || isImporting}
            />
          </View>

          {/* ── Error sheet ──────────────────────────────────────────── */}
          {importError && (
            <View style={[styles.paddingH, { marginTop: spacing.md }]}>
              <View style={styles.errorSheet}>
                <View style={styles.errorTextStack}>
                  <Text role="body" style={styles.errorTitle}>{importError.message}</Text>
                  <Text role="caption" color="mute" style={{ marginTop: spacing.xs }}>
                    {importError.hint}
                  </Text>
                </View>
                <Pressable
                  onPress={() => setImportError(null)}
                  style={styles.errorDismiss}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Dismiss error"
                >
                  <X size={18} color={colors.mute} strokeWidth={1.5} />
                </Pressable>
              </View>
            </View>
          )}

          {/* ── OR divider ───────────────────────────────────────────── */}
          <View style={[styles.paddingH, styles.dividerRow, { marginTop: spacing.xl }]}>
            <View style={styles.dividerLine} />
            <Text role="caption" color="mute" style={styles.dividerLabel}>
              OR
            </Text>
            <View style={styles.dividerLine} />
          </View>

          {/* ── Photo + manual entry ─────────────────────────────────── */}
          <View style={[styles.paddingH, { marginTop: spacing.lg }]}>
            {/* Two buttons, not one "Take a Photo" hiding the library in an
                action sheet: cookbook shots and screenshots usually already
                live in Photos. */}
            <View style={styles.photoRow}>
              <View style={styles.photoButton}>
                <Button
                  variant="secondary"
                  icon={Camera}
                  label="Camera"
                  onPress={() => void handlePhoto('camera')}
                  disabled={isImporting}
                />
              </View>
              <View style={styles.photoButton}>
                <Button
                  variant="secondary"
                  icon={Images}
                  label="Photos"
                  onPress={() => void handlePhoto('library')}
                  disabled={isImporting}
                />
              </View>
            </View>
            <View style={{ height: spacing.md }} />
            <Button
              variant="secondary"
              icon={Pencil}
              label="Enter Manually"
              onPress={() => navigation.navigate('ManualImport')}
              disabled={isImporting}
            />
          </View>

          {/* ── Supported sites footer ───────────────────────────────── */}
          <View style={{ height: spacing.xxl }} />
          <Text role="caption" color="mute" align="center">
            Mesa supports most recipe sites.
          </Text>
        </ScrollView>

        {/* ── Loading overlay ────────────────────────────────────────── */}
        {isImporting && (
          <View style={styles.loadingOverlay} pointerEvents="auto">
            <ActivityIndicator size="large" color={colors.terracotta} />
            <Text role="caption" color="mute" style={{ marginTop: spacing.md }}>
              Reading the recipe…
            </Text>
          </View>
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.cream,
  },
  scrollContent: {
    paddingHorizontal: 0,
  },
  paddingH: {
    paddingHorizontal: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
  },
  headerSide: {
    width: 44,
    alignItems: 'center',
  },
  headerTitle: {
    flex: 1,
    fontWeight: '600',
    textAlign: 'center',
  },
  subheadline: {
    paddingHorizontal: spacing.lg,
  },
  photoRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  photoButton: {
    flex: 1,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.oat,
  },
  dividerLabel: {
    letterSpacing: 0.5,
  },
  errorSheet: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: colors.oat,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.md,
  },
  errorTextStack: {
    flex: 1,
  },
  errorTitle: {
    fontWeight: '600',
  },
  errorDismiss: {
    padding: spacing.xs,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(247, 242, 234, 0.95)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
});
