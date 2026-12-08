import * as Haptics from 'expo-haptics';
import { StatusBar } from 'expo-status-bar';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Bookmark, ChevronRight, Link, Search } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CAPSULE_NAV_CLEARANCE } from '../../components/CapsuleNav';
import { EmptyState } from '../../components/EmptyState';
import { Input } from '../../components/Input';
import { RecipeCard } from '../../components/RecipeCard';
import { Skeleton } from '../../components/Skeleton';
import { Text } from '../../components/Text';
import {
  useCookedRecipeIds,
  useRecipeSearch,
  useRecipesList,
  useRecipeTagIndex,
} from '../../data/hooks';
import { RECIPE_CATEGORY_LABELS, type RecipeListItem } from '../../data/recipes';
import {
  BANK_FILTER_LABELS,
  matchesBankFilter,
  type BankFilterKey,
} from '../../lib/bankFilters';
import type { MainStackParamList, TabsParamList } from '../../navigation/types';
import { colors, radii, spacing } from '../../theme';

type Nav = NativeStackNavigationProp<MainStackParamList>;
type Route = RouteProp<TabsParamList, 'Recipes'>;

const SPACER = { __spacer: true } as const;
type GridItem = RecipeListItem | typeof SPACER;

function asTintKey(value: string | null): 'terracotta' | 'olive' | undefined {
  return value === 'terracotta' || value === 'olive' ? value : undefined;
}

type HeaderProps = {
  searchQuery: string;
  onSearchChange: (text: string) => void;
  searchRef: React.Ref<TextInput>;
  /** The "Your bank" tile Home opened this list with; null shows everything. */
  homeFilter: BankFilterKey | null;
  onClearHomeFilter: () => void;
  /** False while a filter applied from Home is in effect. */
  showAddCard: boolean;
  onAddPress: () => void;
};

// Import entry point for the Recipes screen (the other is the capsule nav's
// "+"). Recipes only — Home deliberately doesn't carry it.
function AddRecipeCard({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Add a recipe"
      style={({ pressed }) => [styles.addCard, pressed && { opacity: 0.85 }]}
    >
      <View style={styles.addIcon}>
        <Link size={20} color={colors.white} strokeWidth={1.8} />
      </View>
      <View style={styles.addText}>
        <Text role="body" style={styles.addTitle}>Add a recipe</Text>
        <Text role="caption" style={styles.addSubtitle}>
          Paste a link, snap a photo, or share from Safari.
        </Text>
      </View>
      <ChevronRight size={18} color={colors.terracotta} strokeWidth={1.8} />
    </Pressable>
  );
}

function ScreenHeader({
  searchQuery,
  onSearchChange,
  searchRef,
  homeFilter,
  onClearHomeFilter,
  showAddCard,
  onAddPress,
}: HeaderProps) {
  return (
    <View>
      <Text role="display">My Recipes</Text>
      <View style={{ height: spacing.base }} />
      {showAddCard && (
        <>
          <AddRecipeCard onPress={onAddPress} />
          <View style={{ height: spacing.base }} />
        </>
      )}
      <Input
        icon={Search}
        value={searchQuery}
        onChangeText={onSearchChange}
        placeholder="Search recipes…"
        accessibilityLabel="Search recipes"
        inputRef={searchRef}
      />

      {/* No filter rows on this screen (V1). A Home "Your bank" tile still
          opens a narrowed list, so say which one and offer the way back. */}
      {homeFilter && (
        <View style={styles.homeFilterRow}>
          <Text role="caption" color="oliveDark" style={styles.homeFilterLabel} numberOfLines={1}>
            Showing: {BANK_FILTER_LABELS[homeFilter]}
          </Text>
          <Pressable
            onPress={onClearHomeFilter}
            accessibilityRole="button"
            accessibilityLabel="Show all recipes"
            hitSlop={12}
            style={({ pressed }) => [styles.homeFilterClear, pressed && { opacity: 0.7 }]}
          >
            <Text role="caption" color="terracotta" style={styles.clearLabel}>
              Show all
            </Text>
          </Pressable>
        </View>
      )}

      {/* Gap between search and card grid */}
      <View style={{ height: spacing.lg }} />
    </View>
  );
}

// 4 placeholder cards to fill the visible viewport while data loads.
function GridSkeleton() {
  return (
    <View style={styles.skeletonGrid}>
      {[0, 1, 2, 3].map((i) => (
        <View key={i} style={styles.skeletonCard}>
          <Skeleton height={140} borderRadius={radii.md} />
          <View style={{ height: spacing.sm }} />
          <Skeleton height={14} width="80%" />
          <View style={{ height: spacing.xs }} />
          <Skeleton height={12} width="40%" />
        </View>
      ))}
    </View>
  );
}

// ─── Screen ───────────────────────────────────────────────────────────────────

export function RecipesScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<Route>();
  const insets = useSafeAreaInsets();
  // Set only by a Home "Your bank" tile; cleared by "Show all".
  const [homeFilter, setHomeFilter] = useState<BankFilterKey | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const searchRef = useRef<TextInput>(null);
  const [focusRequest, setFocusRequest] = useState(0);
  const { data: recipes, ready } = useRecipesList();
  const tagIndex = useRecipeTagIndex();
  const cookedIds = useCookedRecipeIds();

  // Every Home link sets the filter: a tile applies its own, while the search
  // bar and "N recipes" clear any tile filter left from an earlier visit.
  // Keyed on `request` so tapping the same tile twice re-applies it after the
  // user cleared it or searched in between.
  const request = route.params?.request;
  useEffect(() => {
    const params = route.params;
    if (!params) return;
    setHomeFilter(params.filter ?? null);
    if (params.filter) setSearchQuery('');
    if (params.focusSearch) setFocusRequest(params.request);
  }, [request]); // params read fresh; only a new request re-applies them

  // The field remounts when the loading skeleton gives way to the list, so
  // focus waits until the real header is up.
  useEffect(() => {
    if (!focusRequest || !ready) return;
    const frame = requestAnimationFrame(() => searchRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [focusRequest, ready]);
  // null means "nothing typed"; an empty Map means "searched, matched nothing".
  const searchResults = useRecipeSearch(searchQuery);

  const clearHomeFilter = async () => {
    await Haptics.selectionAsync();
    setHomeFilter(null);
  };

  // One action for the "nothing matches" state: back to the whole library.
  const showAll = async () => {
    await Haptics.selectionAsync();
    setHomeFilter(null);
    setSearchQuery('');
  };

  // Home tile filter (if any), then search. Search runs in SQL across title,
  // tags, ingredient names and cook notes (see searchRecipeIds) rather than
  // over the in-memory titles this screen holds.
  const visibleRecipes = recipes.filter((r) => {
    if (
      homeFilter &&
      !matchesBankFilter(homeFilter, r, { tags: tagIndex.get(r.id) ?? [], cookedIds })
    ) {
      return false;
    }
    if (searchResults && !searchResults.has(r.id)) return false;
    return true;
  });

  // Ranked order only while searching — title hits first, then tag, ingredient,
  // notes. Array.sort is stable, so recipes tied on rank keep recency order,
  // which is what the unsearched list is already sorted by.
  const filteredRecipes = searchResults
    ? [...visibleRecipes].sort(
        (a, b) => (searchResults.get(a.id) ?? 0) - (searchResults.get(b.id) ?? 0),
      )
    : visibleRecipes;

  const showSkeleton = !ready;
  const showEmptyState = ready && recipes.length === 0;
  const showNoMatches = ready && recipes.length > 0 && filteredRecipes.length === 0;

  // An odd count leaves the last card alone in its row, where flex: 1 would
  // stretch it full width. A blank spacer keeps it at half.
  const gridData: GridItem[] =
    filteredRecipes.length % 2 === 1 ? [...filteredRecipes, SPACER] : filteredRecipes;

  const renderItem = ({ item }: { item: GridItem }) =>
    '__spacer' in item ? (
      <View style={styles.cardItem} />
    ) : (
    <View style={styles.cardItem}>
      <RecipeCard
        variant="grid"
        title={item.title}
        duration={item.duration}
        tag={item.tag ?? undefined}
        category={item.category ? RECIPE_CATEGORY_LABELS[item.category] : undefined}
        tintKey={asTintKey(item.tintKey)}
        imageUrl={item.imageUrl}
        onPress={() =>
          navigation.navigate('RecipeDetail', { recipeId: item.id })
        }
      />
    </View>
    );

  return (
    <>
      <StatusBar style="dark" />
      <View style={styles.root}>
        {showSkeleton ? (
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[
              styles.listContent,
              {
                paddingTop: insets.top + spacing.lg,
                paddingBottom: insets.bottom + CAPSULE_NAV_CLEARANCE,
              },
            ]}
          >
            <ScreenHeader
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              searchRef={searchRef}
              homeFilter={homeFilter}
              onClearHomeFilter={clearHomeFilter}
              showAddCard={homeFilter === null}
              onAddPress={() => navigation.navigate('Import')}
            />
            <GridSkeleton />
          </ScrollView>
        ) : showEmptyState ? (
          <View style={styles.emptyRoot}>
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={[
                styles.listContent,
                {
                  paddingTop: insets.top + spacing.lg,
                  paddingBottom: insets.bottom + CAPSULE_NAV_CLEARANCE,
                  flexGrow: 1,
                },
              ]}
            >
              <ScreenHeader
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                searchRef={searchRef}
                homeFilter={homeFilter}
                onClearHomeFilter={clearHomeFilter}
                // Empty library: the empty state below carries the import CTA.
                showAddCard={false}
                onAddPress={() => navigation.navigate('Import')}
              />
              <EmptyState
                icon={Bookmark}
                title="No recipes yet."
                description="Paste a recipe link from any cooking site and Mesa cleans it up. Your library starts here."
                ctaLabel="Import a recipe"
                onCta={() => navigation.navigate('Import')}
              />
            </ScrollView>
          </View>
        ) : (
          <FlatList
            data={gridData}
            numColumns={2}
            keyExtractor={(item) => ('__spacer' in item ? '__spacer__' : item.id)}
            showsVerticalScrollIndicator={false}
            ListHeaderComponent={
              <ScreenHeader
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                searchRef={searchRef}
                homeFilter={homeFilter}
                onClearHomeFilter={clearHomeFilter}
                showAddCard={homeFilter === null}
                onAddPress={() => navigation.navigate('Import')}
              />
            }
            ListEmptyComponent={
              showNoMatches ? (
                <View style={styles.noMatchesBlock}>
                  <Text role="body" color="oliveDark" align="center">
                    {searchQuery.trim() || !homeFilter
                      ? 'No recipes match that search.'
                      : `Nothing in ${BANK_FILTER_LABELS[homeFilter]} right now.`}
                  </Text>
                  <View style={{ height: spacing.md }} />
                  <Pressable
                    onPress={showAll}
                    accessibilityRole="button"
                    hitSlop={8}
                    style={({ pressed }) => [styles.clearButton, pressed && { opacity: 0.7 }]}
                  >
                    <Text role="body" color="terracotta" style={styles.clearLabel}>Show all recipes</Text>
                  </Pressable>
                </View>
              ) : null
            }
            renderItem={renderItem}
            columnWrapperStyle={filteredRecipes.length > 0 ? styles.columnWrapper : undefined}
            contentContainerStyle={[
              styles.listContent,
              {
                paddingTop: insets.top + spacing.lg,
                paddingBottom: insets.bottom + CAPSULE_NAV_CLEARANCE,
              },
            ]}
          />
        )}
        {/* Opaque strip under the status bar: the header scrolls away with
            the list, and without this the search field and cards slid straight
            under the clock and the Dynamic Island. */}
        <View pointerEvents="none" style={[styles.statusBackdrop, { height: insets.top }]} />
      </View>
    </>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.cream,
  },
  emptyRoot: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: spacing.lg,
  },
  // Add a recipe card. Inherits the 24 list gutter so it lines up with the
  // title and search field.
  addCard: {
    minHeight: 76,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.clay,
    backgroundColor: colors.white,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  addIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.terracotta,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addText: {
    flex: 1,
    paddingVertical: spacing.sm,
  },
  addTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontWeight: '600',
    fontSize: 15,
    lineHeight: 20,
  },
  addSubtitle: {
    fontSize: 12,
    lineHeight: 16, // 1.35 × 12
  },
  homeFilterRow: {
    marginTop: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  homeFilterLabel: {
    flex: 1,
  },
  homeFilterClear: {
    minHeight: 32,
    justifyContent: 'center',
  },
  columnWrapper: {
    gap: spacing.md,
  },
  cardItem: {
    flex: 1,
    marginBottom: spacing.md,
  },
  statusBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.cream,
  },
  clearButton: {
    minHeight: 44,
    paddingHorizontal: spacing.base,
    justifyContent: 'center',
  },
  clearLabel: {
    fontFamily: 'Inter_600SemiBold',
    fontWeight: '600',
  },
  noMatchesBlock: {
    paddingVertical: spacing.xxl,
    alignItems: 'center',
  },
  skeletonGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  // 50% with the gap baked in, so two cards per row align with the real grid.
  skeletonCard: {
    width: '48%',
  },
});
