import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Camera,
  Clock,
  ExternalLink,
  List,
  MoreHorizontal,
  Pencil,
  Tag,
  Trash2,
  Users,
  Utensils,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import { BackButton } from '../../components/BackButton';
import { BottomActionBar, BOTTOM_ACTION_BAR_HEIGHT } from '../../components/BottomActionBar';
import { Checkbox, CheckText } from '../../components/Checkbox';
import { SegmentedControl, type SegmentOption } from '../../components/SegmentedControl';
import { Skeleton } from '../../components/Skeleton';
import { Text } from '../../components/Text';
import { CategoryPickerSheet } from '../../components/CategoryPickerSheet';
import { useRecipeDetail } from '../../data/hooks';
import {
  getUserPreferences,
  type MeasurementSystem,
} from '../../data/preferences';
import {
  deleteRecipe,
  RECIPE_CATEGORY_LABELS,
  setRecipeCategory,
  setRecipePhoto,
  type RecipeCategory,
} from '../../data/recipes';
import { useLiveReduceMotion } from '../../hooks/useLiveReduceMotion';
import { useSavedChecks } from '../../hooks/useSavedChecks';
import { countChecked, SCALE_LABELS, servingOptions, type ServingScale } from '../../lib/cookFlow';
import { captureRecipePhotoFile, type PhotoSource } from '../../lib/photoImport';
import { convertAmount, formatQuantity, scaleAmount } from '../../lib/units';
import { AFFILIATES_ENABLED } from '../../lib/constants';
import type { MainStackParamList } from '../../navigation/types';
import { buildPrepTasks } from '../PrepMode/prepTasks';
import { colors, withAlpha } from '../../theme';

const PHOTO_HEIGHT = 320;
/** The sheet starts this far above the photo's bottom edge. */
const SHEET_OVERLAP = 30;
/** Back and More sit this far below the safe area, 20 from each edge. */
const BUTTONS_BELOW_INSET = 11;
/** Compact bar shown once the photo has scrolled away (44pt buttons + padding). */
const COMPACT_BAR_HEIGHT = 66;

const SCALE_NAMES: Record<ServingScale, string> = { 0.5: 'Half', 1: 'Original', 1.5: 'One and a half times' };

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

  // Once the photo has scrolled away the status bar sits over Cream, so it
  // switches from light-on-photo to dark, and a compact bar takes the photo's
  // place under the floating buttons.
  const [pastHero, setPastHero] = useState(false);
  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    // The sheet's top edge has reached the bottom of the compact bar.
    const next = y > PHOTO_HEIGHT - SHEET_OVERLAP - (insets.top + COMPACT_BAR_HEIGHT);
    if (next !== pastHero) setPastHero(next);
  };
  const [system, setSystem] = useState<MeasurementSystem>('imperial');
  // Session-only serving multiplier (0.5, 1 or 1.5). Lives in screen state and
  // rides the navigation params into the cook flow — never written to the
  // recipe. It resets when this screen unmounts, i.e. when the user leaves.
  const [scale, setScale] = useState<ServingScale>(1);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  // Reset when the recipe id changes so a fresh load gets one fair shot at
  // fetching the image before we decide it failed.
  const [heroImageFailed, setHeroImageFailed] = useState(false);
  useEffect(() => {
    setHeroImageFailed(false);
  }, [recipe?.id]);
  // Mirrors the persisted recipe.category so the label updates instantly on
  // save without round-tripping through useRecipeDetail's one-shot fetch.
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

  // Ingredient checks, saved per recipe; cleared when a cook is finished.
  const { checks, toggle, loaded: checksLoaded } = useSavedChecks('ingredients', recipe?.id);
  const reduceMotion = useLiveReduceMotion();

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

  // Start on Profile's Default units; default ('imperial') is already the
  // initial state so first render before this completes is fine.
  useEffect(() => {
    let cancelled = false;
    getUserPreferences().then((prefs) => {
      if (!cancelled) setSystem(prefs.measurementSystem);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Session-only, like the serving scale: it rides the params into Prep and
  // Cook Mode and never changes the Default units saved on Profile.
  const handleToggleSystem = (next: MeasurementSystem) => {
    if (next === system) return;
    setSystem(next);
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

  const hasPrepTasks = useMemo(() => (recipe ? buildPrepTasks(recipe).length > 0 : false), [recipe]);

  if (loading || !recipe) {
    return (
      <View style={styles.root}>
        <Skeleton height={PHOTO_HEIGHT} width="100%" borderRadius={0} />
        <View style={[styles.sheet, styles.skeletonSheet]}>
          <Skeleton height={12} width={80} />
          <View style={{ height: 12 }} />
          <Skeleton height={34} width="85%" />
          <View style={{ height: 16 }} />
          <Skeleton height={16} width="60%" />
          <View style={{ height: 22 }} />
          <Skeleton height={44} width="70%" borderRadius={22} />
          <View style={{ height: 26 }} />
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={styles.skeletonRow}>
              <Skeleton height={16} width="85%" />
            </View>
          ))}
        </View>
      </View>
    );
  }

  const showHeroPlaceholder = !imageUrl || heroImageFailed;
  // Scale before converting: scaleAmount emits fractions ("¾ cup") that
  // convertAmount reads back, so the two compose in this order only.
  const displayAmount = (amount: string) => convertAmount(scaleAmount(amount, scale), system);
  // Max 2 affiliate cards per surface (matches Prep Mode and PostCook). Empty
  // while affiliates are off, which hides the Tools section and its disclosure.
  const displayedTools = AFFILIATES_ENABLED ? recipe.tools.slice(0, 2) : [];

  const duration = recipe.duration?.trim();
  // "Other" isn't a meal type, so it gets no label, like a missing category.
  const mealType = category && category !== 'other' ? category : null;
  const ingredientIds = recipe.ingredients.map((i) => i.id);
  const checkedCount = countChecked(checks, ingredientIds);

  const servingSegments: SegmentOption<ServingScale>[] = servingOptions(recipe.servings).map((o) => {
    if (o.servings === null) {
      return { value: o.scale, label: SCALE_LABELS[o.scale], accessibilityLabel: SCALE_NAMES[o.scale] };
    }
    const count = formatQuantity(o.servings);
    return {
      value: o.scale,
      label: count,
      accessibilityLabel: `${count} serving${Math.abs(o.servings - 1) < 1e-9 ? '' : 's'}`,
    };
  });
  const unitSegments: SegmentOption<MeasurementSystem>[] = [
    { value: 'imperial', label: 'US', accessibilityLabel: 'US units' },
    { value: 'metric', label: 'Metric', accessibilityLabel: 'Metric units' },
  ];

  // "View Original" only exists for imported recipes — manual/photo ones have
  // no sourceUrl to open. Category moved here from the old inline chip.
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
      label: category ? 'Change Category' : 'Add Category',
      icon: Tag,
      onPress: () => setPickerOpen(true),
    },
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

  const startCooking = () => {
    if (hasPrepTasks) navigation.navigate('PrepMode', { recipeId: recipe.id, scale, units: system });
    else navigation.navigate('CookMode', { recipeId: recipe.id, scale, units: system });
  };

  return (
    <View style={styles.root}>
      <StatusBar style={pastHero || showHeroPlaceholder ? 'dark' : 'light'} />
      <ScrollView
        style={styles.root}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: BOTTOM_ACTION_BAR_HEIGHT + 24 }}
        onScroll={handleScroll}
        scrollEventThrottle={32}
      >
        {/* ── Photo: full bleed from the top, 320 tall ───────────────────── */}
        <View style={styles.photo}>
          {showHeroPlaceholder ? (
            <Pressable
              onPress={() => showPhotoOptions(recipe.id)}
              disabled={savingPhoto}
              style={[StyleSheet.absoluteFill, styles.placeholder]}
              accessibilityRole="button"
              accessibilityLabel="Add a photo for this recipe"
            >
              <Utensils size={56} color={colors.ink} strokeWidth={1.5} />
            </Pressable>
          ) : (
            <>
              <Image
                source={{ uri: imageUrl! }}
                onError={() => setHeroImageFailed(true)}
                style={StyleSheet.absoluteFill}
                resizeMode="cover"
                accessibilityIgnoresInvertColors
              />
              {/* Scrim so the status bar stays legible on a bright photo. */}
              <LinearGradient
                colors={[withAlpha(colors.ink, 0.45), withAlpha(colors.ink, 0)]}
                style={[styles.scrim, { height: insets.top + 72 }]}
                pointerEvents="none"
              />
            </>
          )}

          {savingPhoto && (
            <View style={styles.saving} pointerEvents="none">
              <ActivityIndicator color={colors.terracotta} />
            </View>
          )}
        </View>

        {/* ── Sheet: starts 30 above the photo's edge, scrolls with it ───── */}
        <View style={styles.sheet}>
          {mealType ? <Text role="flowLabel">{RECIPE_CATEGORY_LABELS[mealType]}</Text> : null}
          {/* Two lines max; capped at 2x so the largest Dynamic Type sizes
              don't break single words across lines. */}
          <Text
            role="detailTitle"
            numberOfLines={2}
            maxFontSizeMultiplier={2}
            accessibilityRole="header"
            style={mealType ? styles.titleBelowLabel : undefined}
          >
            {recipe.title}
          </Text>

          {/* Meta row: each item only when there's data for it. */}
          <View style={styles.metaRow}>
            {duration ? (
              <View style={styles.metaItem}>
                <Clock size={18} color={colors.ink} strokeWidth={1.5} />
                <Text role="detailMeta">{duration}</Text>
              </View>
            ) : null}
            {recipe.servings > 0 ? (
              <View style={styles.metaItem}>
                <Users size={18} color={colors.ink} strokeWidth={1.5} />
                <Text role="detailMeta">
                  {recipe.servings} serving{recipe.servings === 1 ? '' : 's'}
                </Text>
              </View>
            ) : null}
            {recipe.ingredients.length > 0 ? (
              <View style={styles.metaItem}>
                <List size={18} color={colors.ink} strokeWidth={1.5} />
                <Text role="detailMeta">
                  {recipe.ingredients.length} ingredient{recipe.ingredients.length === 1 ? '' : 's'}
                </Text>
              </View>
            ) : null}
          </View>

          {/* ── Servings and units ───────────────────────────────────────── */}
          <View style={styles.controls}>
            <SegmentedControl label="SERVINGS" options={servingSegments} value={scale} onChange={setScale} />
            <SegmentedControl label="UNITS" options={unitSegments} value={system} onChange={handleToggleSystem} />
          </View>

          {/* ── Ingredients ──────────────────────────────────────────────── */}
          <View style={styles.ingredientsHeader}>
            <Text role="sectionTitle" maxFontSizeMultiplier={2.8}>
              Ingredients
            </Text>
            {/* Shown once the saved checks have loaded, so it never jumps
                from "0 of N". */}
            <Text role="countLabel" style={styles.count}>
              {checksLoaded ? `${checkedCount} of ${recipe.ingredients.length}` : ' '}
            </Text>
          </View>

          <View style={styles.ingredientList}>
            {recipe.ingredients.map((ing) => {
              const amount = displayAmount(ing.amount).trim();
              const name = [ing.name.trim(), ing.prep?.trim()].filter(Boolean).join(', ');
              const checked = !!checks[ing.id];
              return (
                <Pressable
                  // Remounted once the saved checks load, so they appear
                  // checked at once instead of animating in.
                  key={`${ing.id}:${checksLoaded ? 1 : 0}`}
                  onPress={() => toggle(ing.id)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked }}
                  accessibilityLabel={[amount, name].filter(Boolean).join(' ')}
                  style={styles.ingredientRow}
                >
                  <Checkbox checked={checked} size={24} reduceMotion={reduceMotion} />
                  <CheckText checked={checked} reduceMotion={reduceMotion} role="ingredientName">
                    {amount ? (
                      <Text role="ingredientAmount" color={checked ? 'mute' : 'ink'}>
                        {amount}{' '}
                      </Text>
                    ) : null}
                    {name}
                  </CheckText>
                </Pressable>
              );
            })}
          </View>

          {/* ── Tags (kept from the old metadata block) ──────────────────── */}
          {recipe.tags.length > 0 && (
            <View style={styles.tagRow}>
              {recipe.tags.map((tag) => (
                <View key={tag} style={styles.tagChip}>
                  <Text role="countLabel">{tag}</Text>
                </View>
              ))}
            </View>
          )}

          {/* ── Tools (affiliate; off while AFFILIATES_ENABLED is false) ─── */}
          {displayedTools.length > 0 && (
            <View style={styles.toolsSection}>
              <Text role="sectionTitle">Tools</Text>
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
        </View>
      </ScrollView>

      {/* Once the photo has scrolled off, a compact Cream bar sits under the
          status bar and the floating buttons, with the title, so content
          never slides under the clock or the buttons. */}
      {pastHero && (
        <View
          pointerEvents="none"
          style={[styles.compactBar, { height: insets.top + COMPACT_BAR_HEIGHT, paddingTop: insets.top }]}
        >
          <Text role="barTitle" numberOfLines={1} align="center">
            {recipe.title}
          </Text>
        </View>
      )}

      {/* Back and More: fixed over the photo, so they stay reachable at any
          scroll position. */}
      <View
        style={[styles.floatingNav, { top: insets.top + BUTTONS_BELOW_INSET }]}
        pointerEvents="box-none"
      >
        <BackButton tone="cream" onPress={() => navigation.goBack()} />
        <Pressable
          onPress={() => setMenuOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="More"
          style={({ pressed }) => [styles.moreButton, pressed && styles.pressed]}
        >
          <MoreHorizontal size={22} color={colors.ink} strokeWidth={1.5} />
        </Pressable>
      </View>

      <BottomActionBar label="Start cooking" topRule onPress={startCooking} />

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
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.cream,
  },
  // ── Photo ───────────────────────────────────────────────────────────
  photo: {
    width: '100%',
    height: PHOTO_HEIGHT,
    backgroundColor: colors.oat,
  },
  placeholder: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.oat,
  },
  scrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  saving: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: withAlpha(colors.cream, 0.6),
  },
  // ── Floating buttons and compact bar ────────────────────────────────
  floatingNav: {
    position: 'absolute',
    left: 20,
    right: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  moreButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.cream,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
  compactBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.cream,
    borderBottomWidth: 1,
    borderBottomColor: withAlpha(colors.ink, 0.1),
    justifyContent: 'center',
    paddingHorizontal: 76,
  },
  // ── Sheet ───────────────────────────────────────────────────────────
  sheet: {
    marginTop: -SHEET_OVERLAP,
    backgroundColor: colors.cream,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    paddingTop: 28,
    paddingHorizontal: 24,
  },
  titleBelowLabel: {
    marginTop: 8,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 18,
    rowGap: 8,
    marginTop: 16,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  controls: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
    marginTop: 22,
  },
  // Wraps at large Dynamic Type, so the count drops under the title instead
  // of being pushed off the screen.
  ingredientsHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    columnGap: 12,
    rowGap: 4,
    marginTop: 26,
  },
  count: {
    marginLeft: 'auto',
  },
  ingredientList: {
    marginTop: 10,
  },
  ingredientRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    minHeight: 48,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: withAlpha(colors.ink, 0.12),
  },
  tagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 24,
  },
  tagChip: {
    backgroundColor: colors.oat,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  toolsSection: {
    marginTop: 32,
  },
  toolsList: {
    gap: 12,
    marginTop: 12,
  },
  disclosure: {
    marginTop: 12,
  },
  // ── Skeleton ────────────────────────────────────────────────────────
  skeletonSheet: {
    flex: 1,
  },
  skeletonRow: {
    paddingVertical: 16,
  },
});
