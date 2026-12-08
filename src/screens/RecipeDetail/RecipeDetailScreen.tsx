import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { Camera, ChevronLeft, ExternalLink, MoreHorizontal, Pencil, Trash2 } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActionSheetIOS,
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Platform,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActionSheet, type ActionSheetItem } from '../../components/ActionSheet';
import { AffiliateCard } from '../../components/AffiliateCard';
import { AffiliateDisclosure } from '../../components/AffiliateDisclosure';
import { Button } from '../../components/Button';
import { RecipeImagePlaceholder } from '../../components/RecipeImagePlaceholder';
import { SectionLabel } from '../../components/SectionLabel';
import { Skeleton } from '../../components/Skeleton';
import { Text } from '../../components/Text';
import { CategoryPickerSheet } from '../../components/CategoryPickerSheet';
import { useRecipeDetail } from '../../data/hooks';
import {
  getUserPreferences,
  setMeasurementSystem,
  type MeasurementSystem,
} from '../../data/preferences';
import {
  deleteRecipe,
  RECIPE_CATEGORY_LABELS,
  setRecipeCategory,
  setRecipePhoto,
  type RecipeCategory,
} from '../../data/recipes';
import { captureRecipePhotoFile, type PhotoSource } from '../../lib/photoImport';
import { convertAmount, formatQuantity, scaleAmount } from '../../lib/units';
import { AFFILIATES_ENABLED } from '../../lib/constants';
import type { MainStackParamList } from '../../navigation/types';
import { ServingScaleControl } from './ServingScaleControl';
import { colors, radii, shadows, spacing } from '../../theme';

/** Height of the pinned CTA bar above the home indicator (button 48 + padding). */
const CTA_BAR_HEIGHT = 48 + spacing.md + spacing.sm;

/** Compact top bar shown after the hero scrolls away (44pt buttons + padding). */
const COMPACT_BAR_HEIGHT = 56;

/**
 * "2 cups shredded carrots, halved". Built from parts so a missing amount
 * ("chili flakes") doesn't leave a leading space that indents the line.
 */
function ingredientLine(amount: string, name: string, prep: string | null): string {
  const base = [amount.trim(), name.trim()].filter(Boolean).join(' ');
  return prep?.trim() ? `${base}, ${prep.trim()}` : base;
}

type Nav = NativeStackNavigationProp<MainStackParamList>;
type Route = RouteProp<MainStackParamList, 'RecipeDetail'>;

export function RecipeDetailScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<Route>();

  const insets = useSafeAreaInsets();
  const { data: recipe, loading, error, reload } = useRecipeDetail(route.params.recipeId);

  // Coming back from Edit Recipe: the detail is a one-shot fetch, so refetch
  // on focus to show the edits. The first focus is the initial load already.
  const firstFocus = React.useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      reload();
    }, [reload]),
  );

  // Once the hero has scrolled away the status bar sits over Cream, so it
  // switches from light-on-photo to dark and gets an opaque strip behind it.
  const [pastHero, setPastHero] = useState(false);
  const [heroHeight, setHeroHeight] = useState(0);
  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    const next = heroHeight > 0 && y > heroHeight - insets.top - 8;
    if (next !== pastHero) setPastHero(next);
  };
  const [system, setSystem] = useState<MeasurementSystem>('imperial');
  // Session-only serving multiplier. Lives in screen state and rides the
  // navigation params into the cook flow — never written to the recipe. It
  // resets when this screen unmounts, i.e. when the user leaves the recipe.
  const [scale, setScale] = useState(1);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  // Reset when the recipe id changes so a fresh load gets one fair shot at
  // fetching the image before we decide it failed.
  const [heroImageFailed, setHeroImageFailed] = useState(false);
  useEffect(() => {
    setHeroImageFailed(false);
  }, [recipe?.id]);
  // Mirrors the persisted recipe.category so the row updates instantly on save
  // without round-tripping through useRecipeDetail's one-shot fetch.
  const [category, setCategory] = useState<RecipeCategory | null>(null);

  useEffect(() => {
    if (recipe) setCategory(recipe.category);
  }, [recipe?.id, recipe?.category]);

  // Same mirror pattern as `category`: useRecipeDetail is a one-shot fetch, so
  // a newly saved photo needs local state to appear without leaving the screen.
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [savingPhoto, setSavingPhoto] = useState(false);

  useEffect(() => {
    if (recipe) setImageUrl(recipe.imageUrl);
  }, [recipe?.id, recipe?.imageUrl]);

  const handlePhotoPick = async (recipeId: string, source: PhotoSource) => {
    const captured = await captureRecipePhotoFile(source);
    if (captured.status === 'cancelled') return;
    if (captured.status === 'error') {
      Alert.alert("Couldn't add photo", captured.message);
      return;
    }

    setSavingPhoto(true);
    try {
      const uri = await setRecipePhoto(recipeId, captured.uri);
      // A fresh filename per save, so the Image cache can't serve the old one.
      setImageUrl(uri);
      setHeroImageFailed(false);
    } catch (e) {
      console.error('[recipeDetail] failed to save photo', e);
      Alert.alert("Couldn't add photo", 'Something went wrong. Please try again.');
    } finally {
      setSavingPhoto(false);
    }
  };

  const showPhotoOptions = (recipeId: string) => {
    if (savingPhoto) return;
    // Mirrors ImportScreen's sheet. Non-iOS falls back to the library picker
    // rather than doing nothing.
    if (Platform.OS !== 'ios') {
      void handlePhotoPick(recipeId, 'library');
      return;
    }
    ActionSheetIOS.showActionSheetWithOptions(
      {
        options: ['Cancel', 'Take Photo', 'Choose from Library'],
        cancelButtonIndex: 0,
        title: 'Recipe photo',
      },
      (buttonIndex) => {
        if (buttonIndex === 1) void handlePhotoPick(recipeId, 'camera');
        else if (buttonIndex === 2) void handlePhotoPick(recipeId, 'library');
      },
    );
  };

  const handleCategoryChange = (next: RecipeCategory | null) => {
    if (!recipe) return;
    if (next === category) return;
    setCategory(next);
    setRecipeCategory(recipe.id, next).catch((e) =>
      console.error('[recipeDetail] failed to persist category', e),
    );
  };

  // Load the persisted measurement preference once; default ('imperial') is
  // already the initial state so first render before this completes is fine.
  useEffect(() => {
    let cancelled = false;
    getUserPreferences().then((prefs) => {
      if (!cancelled) setSystem(prefs.measurementSystem);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleToggleSystem = (next: MeasurementSystem) => {
    if (next === system) return;
    setSystem(next);
    setMeasurementSystem(next).catch((e) =>
      console.error('[recipeDetail] failed to persist measurement system', e),
    );
  };

  const handleViewOriginal = async (url: string) => {
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
      } else {
        Alert.alert("Can't open link", 'This recipe’s source link is no longer valid.');
      }
    } catch (e) {
      console.error('[recipeDetail] openURL failed', e);
      Alert.alert("Can't open link", 'This recipe’s source link is no longer valid.');
    }
  };

  const handleDelete = (recipeId: string) => {
    Alert.alert('Delete this recipe?', "This can't be undone.", [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          deleteRecipe(recipeId)
            .then(() => {
              // Land on the library rather than whichever screen pushed this
              // one — Home's hero could still be pointing at the deleted recipe
              // for a frame while its live query catches up.
              navigation.navigate('Tabs', { screen: 'Recipes' });
            })
            .catch((e) => {
              console.error('[recipeDetail] delete failed', e);
              Alert.alert('Delete failed', 'Something went wrong. Please try again.');
            });
        },
      },
    ]);
  };

  // Phase 3.11 will add a real error state. For now, route back if a phantom ID lands here.
  useEffect(() => {
    if (!loading && (error || !recipe)) {
      navigation.goBack();
    }
  }, [loading, error, recipe, navigation]);

  if (loading || !recipe) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.cream }}>
        {/* Hero image placeholder — full width, edge-to-edge */}
        <Skeleton height={280} width="100%" borderRadius={0} />

        {/* Header row placeholder — same shape as the real header */}
        <View style={[styles.headerRow, styles.skeletonHeaderRow]}>
          <View style={styles.headerSidePlaceholder} />
          <Skeleton height={20} width={200} />
          <View style={styles.headerSidePlaceholder} />
        </View>

        {/* Metadata */}
        <View style={[styles.section, styles.skeletonMetadata]}>
          <Skeleton height={14} width="60%" />
        </View>

        {/* CTA row + ingredients */}
        <View style={[styles.section, styles.skeletonStack]}>
          <View style={styles.skeletonCtaRow}>
            <View style={styles.skeletonCta}>
              <Skeleton height={48} borderRadius={radii.md} />
            </View>
            <View style={styles.skeletonCta}>
              <Skeleton height={48} borderRadius={radii.md} />
            </View>
          </View>
          <View style={{ height: spacing.lg }} />
          <Skeleton height={11} width="35%" />
          <View style={{ height: spacing.md }} />
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={styles.skeletonIngredientRow}>
              <Skeleton height={14} width="90%" />
            </View>
          ))}
        </View>
      </View>
    );
  }

  const showHeroPlaceholder = !imageUrl || heroImageFailed;
  const baseServings = recipe.servings > 0 ? recipe.servings : 1;
  const isScaled = scale !== 1;
  const scaledServings = baseServings * scale;
  const servingsLabel = `${formatQuantity(scaledServings)} serving${
    Math.abs(scaledServings - 1) < 1e-9 ? '' : 's'
  }${isScaled ? ` · scaled from ${recipe.servings}` : ''}`;
  // Scale before converting: scaleAmount emits fractions ("¾ cup") that
  // convertAmount reads back, so the two compose in this order only.
  const displayAmount = (amount: string) => convertAmount(scaleAmount(amount, scale), system);
  // Max 2 affiliate cards per surface (matches Prep Mode and PostCook). Empty
  // while affiliates are off, which hides the Tools section and its disclosure.
  const displayedTools = AFFILIATES_ENABLED ? recipe.tools.slice(0, 2) : [];

  // "View Original" only exists for imported recipes — manual/photo ones have
  // no sourceUrl to open.
  const menuItems: ActionSheetItem[] = [
    {
      label: 'Edit Recipe',
      icon: Pencil,
      onPress: () => navigation.navigate('EditRecipe', { recipeId: recipe.id }),
    },
    ...(recipe.sourceUrl
      ? [
          {
            label: 'View Original',
            icon: ExternalLink,
            onPress: () => void handleViewOriginal(recipe.sourceUrl!),
          },
        ]
      : []),
    {
      label: 'Change Photo',
      icon: Camera,
      onPress: () => showPhotoOptions(recipe.id),
    },
    {
      label: 'Delete Recipe',
      icon: Trash2,
      destructive: true,
      onPress: () => handleDelete(recipe.id),
    },
  ];

  return (
    <>
      <StatusBar style={pastHero || showHeroPlaceholder ? 'dark' : 'light'} />
      <ScrollView
        style={styles.root}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          // Room for the pinned Start Prep / Start Cooking bar.
          { paddingBottom: CTA_BAR_HEIGHT + insets.bottom + spacing.lg },
        ]}
        onScroll={handleScroll}
        scrollEventThrottle={32}
      >
        {/* ── Hero image ──────────────────────────────────────────────── */}
        <View
          style={styles.hero}
          onLayout={(e) => setHeroHeight(e.nativeEvent.layout.height)}
        >
          {showHeroPlaceholder ? (
            <Pressable
              onPress={() => showPhotoOptions(recipe.id)}
              disabled={savingPhoto}
              style={StyleSheet.absoluteFill}
              accessibilityRole="button"
              accessibilityLabel="Add a photo for this recipe"
            >
              <RecipeImagePlaceholder showAddPhoto />
            </Pressable>
          ) : (
            <>
              <Image
                source={{ uri: imageUrl! }}
                onError={() => setHeroImageFailed(true)}
                style={StyleSheet.absoluteFill}
                resizeMode="cover"
              />
              {/* Scrim so the status bar and the floating buttons stay legible
                  on a bright photo. */}
              <LinearGradient
                colors={['rgba(31,28,25,0.45)', 'rgba(31,28,25,0)']}
                style={[styles.heroScrim, { height: insets.top + 72 }]}
                pointerEvents="none"
              />
            </>
          )}

          {savingPhoto && (
            <View style={styles.heroSaving} pointerEvents="none">
              <ActivityIndicator color={colors.terracotta} />
            </View>
          )}
        </View>

        {/* ── Title ───────────────────────────────────────────────────── */}
        {/* Full title, wrapping. It was a one-line centered header that cut
            "30 Minute Thai Red Curry Basil Beef Noodles" to "30 Minute Thai Red…". */}
        <View style={styles.titleBlock}>
          <Text role="headline" style={styles.title}>
            {recipe.title}
          </Text>
        </View>

        {/* ── Metadata ───────────────────────────────────────────────── */}
        <View style={styles.section}>
          <View style={styles.metaRow}>
            <Text role="caption" color="mute">
              {recipe.duration} · {servingsLabel}
            </Text>
            <Pressable
              onPress={() => setPickerOpen(true)}
              accessibilityRole="button"
              accessibilityLabel={
                category
                  ? `Category: ${RECIPE_CATEGORY_LABELS[category]}, tap to change`
                  : 'Add category'
              }
              style={({ pressed }) => [styles.categoryChip, pressed && { opacity: 0.6 }]}
              hitSlop={8}
            >
              <Text role="caption" color={category ? 'terracotta' : 'inkMuted'} style={styles.categoryLabel}>
                {category ? RECIPE_CATEGORY_LABELS[category] : 'Add category'}
              </Text>
            </Pressable>
          </View>
          {recipe.tags.length > 0 && (
            <>
              <View style={{ height: spacing.sm }} />
              <View style={styles.tagRow}>
                {recipe.tags.map((tag) => (
                  <View key={tag} style={styles.tagChip}>
                    <Text role="caption" color="mute">{tag}</Text>
                  </View>
                ))}
              </View>
            </>
          )}
          <View style={{ height: spacing.base }} />
          <ServingScaleControl
            baseServings={baseServings}
            scale={scale}
            onChange={setScale}
          />
        </View>

        {/* ── Ingredients ────────────────────────────────────────────── */}
        <View style={[styles.section, styles.ingredientsSection]}>
          <View style={styles.ingredientsHeader}>
            <SectionLabel>INGREDIENTS</SectionLabel>
            <View style={styles.unitToggle}>
              <Pressable
                onPress={() => handleToggleSystem('imperial')}
                accessibilityRole="button"
                accessibilityLabel="Show ingredients in US units"
                accessibilityState={{ selected: system === 'imperial' }}
                hitSlop={8}
              >
                <Text
                  role="caption"
                  color={system === 'imperial' ? 'terracotta' : 'inkMuted'}
                  style={system === 'imperial' ? styles.unitActive : undefined}
                >
                  US
                </Text>
              </Pressable>
              <Text role="caption" color="inkMuted">·</Text>
              <Pressable
                onPress={() => handleToggleSystem('metric')}
                accessibilityRole="button"
                accessibilityLabel="Show ingredients in metric units"
                accessibilityState={{ selected: system === 'metric' }}
                hitSlop={8}
              >
                <Text
                  role="caption"
                  color={system === 'metric' ? 'terracotta' : 'inkMuted'}
                  style={system === 'metric' ? styles.unitActive : undefined}
                >
                  METRIC
                </Text>
              </Pressable>
            </View>
          </View>
          <View style={{ height: spacing.md }} />

          {/* Every ingredient, always. A 4-item preview above a "Show all"
              link hid most of the list on a screen that had room for it. */}
          {recipe.ingredients.map((ing) => (
            <View key={ing.id} style={styles.ingredientRow}>
              <View style={styles.bullet} />
              <Text role="body" style={styles.ingredientText}>
                {ingredientLine(displayAmount(ing.amount), ing.name, ing.prep)}
              </Text>
            </View>
          ))}

        </View>

        {/* ── Tools ──────────────────────────────────────────────────── */}
        {displayedTools.length > 0 && (
          <View style={[styles.section, styles.toolsSection]}>
            <SectionLabel>TOOLS</SectionLabel>
            <View style={{ height: spacing.md }} />
            <View style={styles.toolsList}>
              {displayedTools.map((tool) => (
                <AffiliateCard
                  key={tool.id}
                  productName={tool.name}
                  partner={tool.partner}
                  toolId={tool.id}
                  recipeId={recipe.id}
                  affiliateUrl={tool.affiliateUrl}
                  source="recipe_detail"
                />
              ))}
            </View>
            <View style={styles.disclosure}>
              <AffiliateDisclosure />
            </View>
          </View>
        )}

      </ScrollView>

      {/* Once the photo has scrolled off, a compact bar takes its place: an
          opaque strip under the status bar and the floating buttons, with the
          title, so content never slides under the clock or the buttons. */}
      {pastHero && (
        <View
          pointerEvents="none"
          style={[styles.compactBar, { height: insets.top + COMPACT_BAR_HEIGHT, paddingTop: insets.top }]}
        >
          <Text role="body" numberOfLines={1} style={styles.compactTitle}>
            {recipe.title}
          </Text>
        </View>
      )}
      {showHeroPlaceholder && !pastHero && (
        <View pointerEvents="none" style={[styles.statusBackdrop, { height: insets.top }]} />
      )}

      {/* Floating nav buttons: fixed over the hero so back and options stay
          reachable at any scroll position. */}
      <View style={[styles.floatingNav, { top: insets.top + spacing.xs }]} pointerEvents="box-none">
        <Pressable
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          hitSlop={4}
          style={({ pressed }) => [styles.floatingButton, pressed && { opacity: 0.7 }]}
        >
          <ChevronLeft size={22} color={colors.ink} strokeWidth={2} />
        </Pressable>
        <Pressable
          onPress={() => setMenuOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Recipe options"
          hitSlop={4}
          style={({ pressed }) => [styles.floatingButton, pressed && { opacity: 0.7 }]}
        >
          <MoreHorizontal size={22} color={colors.ink} strokeWidth={2} />
        </Pressable>
      </View>

      {/* ── Pinned CTAs ──────────────────────────────────────────────── */}
      {/* Pinned so starting to cook is one tap from anywhere in a long
          ingredient list, not a scroll back to the top. */}
      <View style={[styles.ctaBar, { paddingBottom: insets.bottom + spacing.sm }]}>
        <View style={styles.ctaItem}>
          <Button
            variant="secondary"
            label="Start Prep"
            onPress={() => navigation.navigate('PrepMode', { recipeId: recipe.id, scale })}
          />
        </View>
        <View style={styles.ctaItem}>
          <Button
            variant="primary"
            label="Start Cooking →"
            onPress={() => navigation.navigate('CookMode', { recipeId: recipe.id, scale })}
          />
        </View>
      </View>

      <ActionSheet
        visible={menuOpen}
        title={recipe.title}
        items={menuItems}
        onClose={() => setMenuOpen(false)}
      />

      <CategoryPickerSheet
        visible={pickerOpen}
        value={category}
        onSelect={handleCategoryChange}
        onClose={() => setPickerOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  heroSaving: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(247, 242, 234, 0.6)',
  },
  root: {
    flex: 1,
    backgroundColor: colors.cream,
  },
  scrollContent: {
    paddingBottom: spacing.xxl,
  },
  // ── Hero ────────────────────────────────────────────────────────────
  hero: {
    width: '100%',
    aspectRatio: 4 / 3,
    backgroundColor: colors.oat,
  },
  heroScrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  statusBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.cream,
  },
  compactBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.cream,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(31, 28, 25, 0.12)',
    justifyContent: 'center',
    paddingHorizontal: 72,
  },
  compactTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontWeight: '600',
    textAlign: 'center',
  },
  floatingNav: {
    position: 'absolute',
    left: spacing.base,
    right: spacing.base,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  floatingButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(247, 242, 234, 0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.card,
  },
  titleBlock: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
  },
  title: {
    fontFamily: 'Inter_700Bold',
    fontWeight: '700',
    fontSize: 26,
    lineHeight: 32,
    letterSpacing: -0.4,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    columnGap: spacing.sm,
    rowGap: spacing.xs,
  },
  categoryChip: {
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: 'rgba(138, 58, 30, 0.35)',
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  categoryLabel: {
    fontFamily: 'Inter_600SemiBold',
    fontWeight: '600',
  },
  ctaBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    backgroundColor: colors.cream,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(31, 28, 25, 0.12)',
  },
  // ── Header row (sits on Cream below the image) ──────────────────────
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.base,
    paddingTop: spacing.md,
  },
  headerTitle: {
    flex: 1,
    fontWeight: '600',
    textAlign: 'center',
    paddingHorizontal: spacing.sm,
  },
  // ── Body sections ───────────────────────────────────────────────────
  section: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  ctaRow: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.base,
  },
  ctaItem: {
    flex: 1,
  },
  // Auto-generated tags: descriptive, not interactive. Recipes search matches
  // them, so typing a tag word there finds every recipe that carries it.
  tagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  tagChip: {
    backgroundColor: colors.oat,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  categoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    alignSelf: 'flex-start',
  },
  ingredientsSection: {
    paddingTop: spacing.xl,
  },
  ingredientsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  unitToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  unitActive: {
    fontWeight: '700',
  },
  toolsSection: {
    paddingTop: spacing.xl,
  },
  toolsList: {
    gap: spacing.md,
  },
  disclosure: {
    marginTop: spacing.md,
    marginBottom: spacing.lg,
  },
  ingredientRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: spacing.sm,
  },
  // A drawn dot centred on the first line (body lineHeight 26), not a "·"
  // glyph, which sat high and small.
  bullet: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: colors.clay,
    marginTop: 11,
    marginRight: spacing.md,
  },
  ingredientText: {
    flex: 1,
  },
  // ── Skeleton placeholders ───────────────────────────────────────────
  skeletonHeaderRow: {
    paddingHorizontal: spacing.base,
    paddingTop: spacing.md,
  },
  headerSidePlaceholder: {
    width: 40,
    height: 40,
  },
  skeletonMetadata: {
    paddingTop: spacing.md,
  },
  skeletonStack: {
    paddingTop: spacing.lg,
  },
  skeletonCtaRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  skeletonCta: {
    flex: 1,
  },
  skeletonIngredientRow: {
    marginBottom: spacing.sm,
  },
});
