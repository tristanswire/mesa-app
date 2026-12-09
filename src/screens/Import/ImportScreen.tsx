import {
  CommonActions,
  type NavigationAction,
  useNavigation,
  useRoute,
  type RouteProp,
} from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as Clipboard from 'expo-clipboard';
import { ClipboardPasteButton, type PasteEventPayload } from 'expo-clipboard';
import { StatusBar } from 'expo-status-bar';
import { Camera, Image as ImageIcon, Link, Pen } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  AppState,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomSheet, SCRIM_COLOR, SHEET_DURATION_MS } from '../../components/BottomSheet';
import { PillButton } from '../../components/PillButton';
import { SegmentedControl } from '../../components/SegmentedControl';
import { Text } from '../../components/Text';
import {
  importRecipeFromPhoto,
  importRecipeFromText,
  importRecipeFromUrl,
  MAX_MANUAL_TEXT_CHARS,
  type ImportFailureReason,
  type ImportResult,
} from '../../data/import';
import { useLiveReduceMotion } from '../../hooks/useLiveReduceMotion';
import { extractUrl, useClipboardUrl } from '../../hooks/useClipboardUrl';
import {
  classifyLinkFailure,
  isValidRecipeLink,
  LINK_FAILURE_COPY,
  type LinkFailureCause,
} from '../../lib/importErrors';
import { captureRecipePhoto, type PhotoSource } from '../../lib/photoImport';
import type { ImportMode, MainStackParamList } from '../../navigation/types';
import { colors, typography } from '../../theme';
import { CHECK_DRAW_MS, ImportLoader } from './ImportLoader';
import { OatPill, PhotoRow } from './ImportParts';

type Nav = NativeStackNavigationProp<MainStackParamList>;
type Route = RouteProp<MainStackParamList, 'Import'>;

/**
 * form: the sheet with the method control. loading / success: the centered
 * card. error: the sheet with no title. leaving: success is done, the card
 * and scrim fade before Detail opens.
 */
type Phase = 'form' | 'loading' | 'success' | 'error' | 'leaving';

/**
 * What the error sheet says. A link failure gets the sheet's own words for
 * its cause; photo and text failures, rate limits and offline show the
 * service's or app's message under "No recipe found."
 */
type ImportFailure =
  | { kind: 'link'; cause: LinkFailureCause }
  | { kind: 'message'; message: string };

const MESSAGE_FAILURE_TITLE = 'No recipe found.';

function failureCopy(failure: ImportFailure): { title: string; body: string } {
  if (failure.kind === 'link') return LINK_FAILURE_COPY[failure.cause];
  return { title: MESSAGE_FAILURE_TITLE, body: failure.message };
}

/**
 * A link failure's cause, read from the service's message: a page it couldn't
 * open and an address it rejected have their own words, and a page with no
 * recipe keeps "No recipe found." Rate limits, oversize requests and offline
 * keep their own message.
 */
function linkFailure(result: { error: string; reason: ImportFailureReason }): ImportFailure {
  const cause = classifyLinkFailure(result.error);
  if (cause !== 'no_recipe') return { kind: 'link', cause };
  if (result.reason === 'no_recipe') return { kind: 'link', cause: 'no_recipe' };
  return { kind: 'message', message: result.error };
}

const METHOD_OPTIONS = [
  { value: 'link' as const, label: 'Link', icon: Link },
  { value: 'photo' as const, label: 'Photo', icon: Camera },
  { value: 'type' as const, label: 'Type', icon: Pen },
];

/** Type mode: the counter appears only near the cap, as a warning. */
const COUNTER_VISIBLE_AT = 15_000;
/** Type mode's box: 300 tall, shrinking to this before the sheet scrolls. */
const TEXT_BOX_HEIGHT = 300;
const TEXT_BOX_MIN_HEIGHT = 120;
/** How long the drawn check stays before the card closes. */
const SUCCESS_HOLD_MS = 350;
const CARD_FADE_MS = 200;
const EASE_OUT = Easing.out(Easing.cubic);

/** The link as the loading card shows it: no "https://". */
function displayLink(link: string): string {
  return link.replace(/^https?:\/\//i, '');
}

function announce(message: string) {
  if (Platform.OS === 'ios') {
    AccessibilityInfo.announceForAccessibilityWithOptions(message, { queue: true });
  } else {
    AccessibilityInfo.announceForAccessibility(message);
  }
}

export function ImportScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<Route>();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const reduceMotion = useLiveReduceMotion();

  const params = route.params;
  const [mode, setMode] = useState<ImportMode>(params?.mode ?? 'link');
  // Each mode keeps what was typed in it.
  const [url, setUrl] = useState(params?.prefilledUrl ?? '');
  const [text, setText] = useState('');
  const [phase, setPhase] = useState<Phase>('form');
  const [failure, setFailure] = useState<ImportFailure | null>(null);
  const [sourceLine, setSourceLine] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const [contentRoom, setContentRoom] = useState(0);
  const [typeChrome, setTypeChrome] = useState(0);

  const phaseRef = useRef<Phase>(phase);
  phaseRef.current = phase;
  const closingRef = useRef(false);
  /** Set once the screen may really go: beforeRemove stops blocking. */
  const leavingRef = useRef(false);
  /** A back action held while the sheet slides out. */
  const pendingLeave = useRef<NavigationAction | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const recipeIdRef = useRef<string | null>(null);
  const capturingRef = useRef(false);
  const urlInputRef = useRef<TextInput>(null);

  const scrim = useSharedValue(0);
  const scrimStyle = useAnimatedStyle(() => ({ opacity: scrim.value }));

  useEffect(() => {
    scrim.value = withTiming(1, { duration: SHEET_DURATION_MS, easing: EASE_OUT });
  }, [scrim]);

  // A new entry while open (the share extension's link, a first-run door)
  // resets the sheet to what it asks for. Never mid-import.
  const prefilledUrl = params?.prefilledUrl;
  const paramMode = params?.mode;
  const firstParams = useRef(true);
  useEffect(() => {
    if (firstParams.current) {
      firstParams.current = false;
      return;
    }
    if (phaseRef.current !== 'form' && phaseRef.current !== 'error') return;
    if (prefilledUrl) setUrl(prefilledUrl);
    setMode(paramMode ?? 'link');
    setFailure(null);
    setPhase('form');
  }, [prefilledUrl, paramMode]);

  // Home's "Paste a link" door focuses the field once the sheet is up.
  useEffect(() => {
    if (paramMode !== 'link' || prefilledUrl) return;
    const timer = setTimeout(() => urlInputRef.current?.focus(), SHEET_DURATION_MS);
    return () => clearTimeout(timer);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, on open

  // ── Clipboard ───────────────────────────────────────────────────────────
  // Whether a link is on the clipboard, asked without reading it (no paste
  // prompt). Re-asked when the app comes back, after copying a link elsewhere.
  const { hasUrl: clipboardHasUrl, refresh: refreshClipboard } = useClipboardUrl();
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshClipboard();
    });
    return () => sub.remove();
  }, [refreshClipboard]);
  const showPaste = Clipboard.isPasteButtonAvailable && clipboardHasUrl && url.length === 0;

  const handlePaste = (data: PasteEventPayload) => {
    if (data.type !== 'text' || !data.text) return;
    setUrl(extractUrl(data.text) ?? data.text.trim());
  };

  // ── Closing ─────────────────────────────────────────────────────────────

  const requestClose = useCallback(() => {
    const current = phaseRef.current;
    if (current !== 'form' && current !== 'error') return;
    if (closingRef.current) return;
    closingRef.current = true;
    Keyboard.dismiss();
    setClosing(true);
    scrim.value = withTiming(0, { duration: SHEET_DURATION_MS, easing: EASE_OUT });
  }, [scrim]);

  const leave = useCallback(
    (action: NavigationAction | null) => {
      leavingRef.current = true;
      if (action) navigation.dispatch(action);
      else if (navigation.canGoBack()) navigation.goBack();
      // Nothing under the sheet (a stack restored without Tabs): land on Tabs
      // rather than leave a closed sheet over an empty window.
      else navigation.dispatch(CommonActions.reset({ index: 0, routes: [{ name: 'Tabs' }] }));
    },
    [navigation],
  );

  /** The sheet finished sliding out: if it was closing, the screen goes too. */
  const onSheetClosed = useCallback(() => {
    if (!closingRef.current) return;
    leave(pendingLeave.current);
  }, [leave]);

  const cancelImport = useCallback(() => {
    if (phaseRef.current !== 'loading') return;
    abortRef.current?.abort();
    abortRef.current = null;
    setPhase('form');
  }, []);

  // Back (Android's button, or anything else that pops this screen) runs
  // through the same close: the sheet slides out first. Mid-import it
  // cancels the import instead; the card can't be dismissed.
  useEffect(
    () =>
      navigation.addListener('beforeRemove', (e) => {
        if (leavingRef.current) return;
        e.preventDefault();
        const current = phaseRef.current;
        if (current === 'loading') {
          cancelImport();
          return;
        }
        if (current !== 'form' && current !== 'error') return;
        pendingLeave.current = e.data.action;
        requestClose();
      }),
    [navigation, cancelImport, requestClose],
  );

  // Abandon a request if the screen goes away under it.
  useEffect(() => () => abortRef.current?.abort(), []);

  // ── Importing ───────────────────────────────────────────────────────────

  const startImport = async (
    run: (signal: AbortSignal) => Promise<ImportResult>,
    from: ImportMode,
    source: string | null,
  ) => {
    if (phaseRef.current !== 'form' || closingRef.current) return;
    Keyboard.dismiss();
    const controller = new AbortController();
    abortRef.current = controller;
    setSourceLine(source);
    setFailure(null);
    setPhase('loading');
    phaseRef.current = 'loading';

    const result = await run(controller.signal);
    // Cancelled (or replaced) while in flight: the sheet is already back.
    if (controller.signal.aborted || abortRef.current !== controller) return;
    abortRef.current = null;

    if (result.success) {
      recipeIdRef.current = result.recipeId;
      setPhase('success');
      return;
    }
    if (result.reason === 'cancelled') return;
    setFailure(from === 'link' ? linkFailure(result) : { kind: 'message', message: result.error });
    setPhase('error');
  };

  const hasLinkText = url.trim().length > 0;
  const submitLink = () => {
    if (!hasLinkText || phaseRef.current !== 'form' || closingRef.current) return;
    // Checked here first, so a typo gets its own message without a request.
    const link = extractUrl(url);
    if (!link || !isValidRecipeLink(link)) {
      Keyboard.dismiss();
      setFailure({ kind: 'link', cause: 'invalid_link' });
      setPhase('error');
      phaseRef.current = 'error';
      return;
    }
    void startImport((signal) => importRecipeFromUrl(link, signal), 'link', displayLink(link));
  };

  const trimmedText = text.trim();
  const submitText = () => {
    if (!trimmedText) return;
    void startImport((signal) => importRecipeFromText(trimmedText, signal), 'type', null);
  };

  /**
   * The picker and the permission prompt are their own modal UI, so the sheet
   * stays up behind them. A picked photo goes straight to Loading.
   */
  const handlePhoto = async (source: PhotoSource) => {
    if (capturingRef.current || phaseRef.current !== 'form') return;
    capturingRef.current = true;
    const photo = await captureRecipePhoto(source);
    capturingRef.current = false;
    if (photo.status === 'cancelled') return;
    if (photo.status === 'error') {
      setFailure({ kind: 'message', message: photo.message });
      setPhase('error');
      return;
    }
    void startImport((signal) => importRecipeFromPhoto(photo.base64, signal), 'photo', null);
  };

  // Success (Motion #8): the check draws, holds, then the card and scrim fade
  // and the new recipe's Detail replaces the import flow.
  useEffect(() => {
    if (phase !== 'success') return;
    const drawMs = reduceMotion ? 0 : CHECK_DRAW_MS;
    const timer = setTimeout(() => {
      setPhase('leaving');
      scrim.value = withTiming(0, { duration: CARD_FADE_MS, easing: EASE_OUT });
    }, drawMs + SUCCESS_HOLD_MS);
    return () => clearTimeout(timer);
  }, [phase, reduceMotion, scrim]);

  useEffect(() => {
    if (phase !== 'leaving') return;
    const timer = setTimeout(() => {
      const recipeId = recipeIdRef.current;
      if (!recipeId) return;
      leave(
        CommonActions.reset({
          index: 1,
          routes: [{ name: 'Tabs' }, { name: 'RecipeDetail', params: { recipeId } }],
        }),
      );
    }, CARD_FADE_MS);
    return () => clearTimeout(timer);
  }, [phase, leave]);

  // ── VoiceOver ───────────────────────────────────────────────────────────

  useEffect(() => {
    if (phase === 'loading') announce('Importing. Reading the recipe.');
    if (phase === 'success') announce('Recipe imported.');
  }, [phase]);

  const copy = failure ? failureCopy(failure) : null;
  const failureTitle = copy?.title ?? '';
  const failureBody = copy?.body ?? '';
  useEffect(() => {
    if (phase !== 'error' || !failureBody) return;
    // After the sheet's own focus move to Close, so neither cuts the other off.
    const timer = setTimeout(() => announce(`${failureTitle} ${failureBody}`), SHEET_DURATION_MS + 100);
    return () => clearTimeout(timer);
  }, [phase, failureTitle, failureBody]);

  // ── Error actions ───────────────────────────────────────────────────────

  const backToForm = (next: ImportMode) => {
    setMode(next);
    setFailure(null);
    setPhase('form');
  };

  // ── Layout ──────────────────────────────────────────────────────────────

  // Type mode's box takes what the sheet has left, up to 300, so at large
  // type or with the keyboard up it shrinks before the sheet scrolls.
  const textBoxHeight = Math.round(
    Math.min(TEXT_BOX_HEIGHT, Math.max(TEXT_BOX_MIN_HEIGHT, contentRoom > 0 ? contentRoom - typeChrome : TEXT_BOX_HEIGHT)),
  );

  const sheetOpen = !closing && (phase === 'form' || phase === 'error');
  const cardVisible = phase === 'loading' || phase === 'success';
  const busy = phase !== 'form';

  const formBody = (
    <View
      onLayout={(e) => {
        if (mode !== 'type') return;
        // Everything in the sheet's body except Type mode's box.
        const chrome = e.nativeEvent.layout.height - textBoxHeight;
        if (Math.abs(chrome - typeChrome) > 1) setTypeChrome(chrome);
      }}
    >
      <View style={styles.method}>
        <SegmentedControl
          label="Import method"
          hideLabel
          size="lg"
          options={METHOD_OPTIONS}
          value={mode}
          onChange={setMode}
        />
      </View>

      {mode === 'link' && (
        <View>
          <Text role="controlLabel" style={styles.fieldLabel}>
            Recipe link
          </Text>
          <View style={styles.linkField}>
            <TextInput
              ref={urlInputRef}
              value={url}
              onChangeText={setUrl}
              placeholder="Paste a link from any site"
              placeholderTextColor={colors.mute}
              keyboardType="url"
              textContentType="URL"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="go"
              onSubmitEditing={submitLink}
              accessibilityLabel="Recipe link"
              style={styles.linkInput}
            />
            {/* The system paste control (UIPasteControl): the user's tap is
                the permission, so iOS shows no "Allow Paste" prompt. Shown
                while the field is empty and the clipboard holds a link. */}
            {showPaste && (
              <ClipboardPasteButton
                onPress={handlePaste}
                acceptedContentTypes={['url', 'plain-text']}
                displayMode="labelOnly"
                cornerStyle="capsule"
                backgroundColor={colors.oat}
                foregroundColor={colors.ink}
                style={styles.pasteButton}
              />
            )}
          </View>
          <Text role="helper" style={styles.helperBelowField}>
            Mesa keeps the ingredients and steps. The ads and life stories stay behind.
          </Text>
          <PillButton
            label="Import recipe"
            onPress={submitLink}
            disabled={!hasLinkText || busy}
            style={styles.importButton}
          />
        </View>
      )}

      {mode === 'photo' && (
        <View>
          <View style={styles.photoRows}>
            <PhotoRow
              icon={Camera}
              title="Take a photo"
              subtitle="Use your camera"
              onPress={() => void handlePhoto('camera')}
              disabled={busy}
            />
            <PhotoRow
              icon={ImageIcon}
              title="Choose from library"
              subtitle="Pick a photo you already have"
              onPress={() => void handlePhoto('library')}
              disabled={busy}
              last
            />
          </View>
          <Text role="helper" style={styles.photoHelper}>
            Cookbook pages and handwritten cards both work. Mesa reads the photo and writes out the steps
            with amounts inline.
          </Text>
        </View>
      )}

      {mode === 'type' && (
        <View>
          <Text role="controlLabel" style={styles.fieldLabel}>
            Recipe text
          </Text>
          <TextInput
            value={text}
            onChangeText={setText}
            multiline
            maxLength={MAX_MANUAL_TEXT_CHARS}
            placeholder="Paste or type the ingredients and steps"
            placeholderTextColor={colors.mute}
            textAlignVertical="top"
            accessibilityLabel="Recipe text"
            style={[styles.textBox, { height: textBoxHeight }]}
          />
          {text.length >= COUNTER_VISIBLE_AT && (
            <Text role="counter" align="right" style={styles.counter}>
              {`${text.length.toLocaleString()} / ${MAX_MANUAL_TEXT_CHARS.toLocaleString()}`}
            </Text>
          )}
          <Text role="helper" style={styles.helperBelowField}>
            Any order, any format. Mesa sorts it into ingredients and steps.
          </Text>
          <PillButton
            label="Import recipe"
            onPress={submitText}
            disabled={!trimmedText || busy}
            style={styles.importButton}
          />
        </View>
      )}
    </View>
  );

  const errorBody = (
    <View>
      <Text role="flowLabel" style={styles.errorLabel}>
        Couldn&apos;t import
      </Text>
      <Text role="sheetTitle" accessibilityRole="alert" style={styles.errorTitle}>
        {failureTitle}
      </Text>
      <Text role="sheetBody" style={styles.errorBody}>
        {failureBody}
      </Text>
      <PillButton label="Try another link" onPress={() => backToForm('link')} style={styles.tryAgain} />
      <View style={styles.errorPills}>
        <OatPill icon={Camera} label="Use a photo" onPress={() => backToForm('photo')} />
        <OatPill icon={Pen} label="Type it in" onPress={() => backToForm('type')} />
      </View>
    </View>
  );

  return (
    <>
      <StatusBar style="light" />
      <View style={styles.root}>
        {/* Ink 55% over the screen underneath. A tap closes the sheet; it does
            nothing while the Loading card is up. */}
        <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, scrimStyle]}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={requestClose}
            accessible={false}
            importantForAccessibility="no"
          />
        </Animated.View>

        <BottomSheet
          open={sheetOpen}
          onRequestClose={requestClose}
          onClosed={onSheetClosed}
          title={phase === 'error' ? undefined : 'Add a recipe'}
          scrim={false}
          presentation="inline"
          onBodyMaxHeight={setContentRoom}
        >
          {phase === 'error' ? errorBody : formBody}
        </BottomSheet>

        {cardVisible && (
          <View style={styles.cardLayer} pointerEvents="box-none">
            <Animated.View
              entering={FadeIn.duration(CARD_FADE_MS)}
              exiting={FadeOut.duration(CARD_FADE_MS)}
              style={[styles.card, { maxHeight: windowHeight - insets.top - insets.bottom - 40 }]}
              accessibilityViewIsModal
            >
              <ScrollView
                bounces={false}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.cardContent}
              >
                <View style={styles.tile}>
                  <ImportLoader state={phase === 'success' ? 'success' : 'loading'} reduceMotion={reduceMotion} />
                </View>
                <Text role="flowLabel" align="center" style={styles.cardLabel}>
                  Importing
                </Text>
                <View accessibilityLiveRegion="polite" style={styles.cardTitle}>
                  <Text role="sheetTitle" align="center">
                    Reading the recipe.
                  </Text>
                </View>
                {sourceLine ? (
                  <Text role="statusLine" align="center" numberOfLines={1} style={styles.cardSource}>
                    {sourceLine}
                  </Text>
                ) : null}
                <Pressable
                  onPress={cancelImport}
                  disabled={phase !== 'loading'}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: phase !== 'loading' }}
                  hitSlop={8}
                  style={({ pressed }) => [styles.cancel, pressed && styles.pressed]}
                >
                  <Text role="linkButton" style={styles.underline}>
                    Cancel import
                  </Text>
                </Pressable>
              </ScrollView>
            </Animated.View>
          </View>
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  scrim: {
    backgroundColor: SCRIM_COLOR,
  },
  method: {
    marginTop: 20,
  },
  fieldLabel: {
    marginTop: 24,
  },
  linkField: {
    marginTop: 8,
    minHeight: 56,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    paddingLeft: 16,
    paddingRight: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  linkInput: {
    flex: 1,
    minHeight: 53,
    paddingVertical: 0,
    fontFamily: typography.ingredientName.fontFamily,
    fontSize: 16,
    color: colors.ink,
  },
  // UIPasteControl draws its own "Paste" label and sizes it to this frame;
  // only its fill, label colour and capsule corners can be set.
  pasteButton: {
    width: 76,
    height: 40,
  },
  helperBelowField: {
    marginTop: 12,
  },
  importButton: {
    marginTop: 24,
  },
  photoRows: {
    marginTop: 24,
  },
  photoHelper: {
    marginTop: 16,
  },
  textBox: {
    marginTop: 8,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    paddingTop: 14,
    paddingBottom: 14,
    paddingHorizontal: 16,
    fontFamily: typography.ingredientName.fontFamily,
    fontSize: 16,
    lineHeight: 23,
    color: colors.ink,
  },
  counter: {
    marginTop: 6,
  },
  errorLabel: {
    marginTop: 4,
  },
  errorTitle: {
    marginTop: 10,
  },
  errorBody: {
    marginTop: 10,
  },
  tryAgain: {
    marginTop: 28,
  },
  errorPills: {
    marginTop: 12,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  cardLayer: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  card: {
    backgroundColor: colors.cream,
    borderRadius: 30,
    overflow: 'hidden',
  },
  cardContent: {
    paddingTop: 32,
    paddingHorizontal: 24,
    paddingBottom: 24,
    alignItems: 'center',
  },
  tile: {
    width: 96,
    height: 96,
    borderRadius: 28,
    backgroundColor: colors.oat,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardLabel: {
    marginTop: 20,
  },
  cardTitle: {
    marginTop: 10,
  },
  cardSource: {
    marginTop: 10,
    alignSelf: 'stretch',
  },
  cancel: {
    marginTop: 18,
    minHeight: 44,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  underline: {
    textDecorationLine: 'underline',
  },
  pressed: {
    opacity: 0.7,
  },
});
