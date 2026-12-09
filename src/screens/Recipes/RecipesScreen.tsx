import * as Haptics from 'expo-haptics';
import { StatusBar } from 'expo-status-bar';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ArrowRight, Plus, Search, Utensils } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { FlatList, Image, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CAPSULE_NAV_CLEARANCE } from '../../components/CapsuleNav';
import { Skeleton } from '../../components/Skeleton';
import { Text } from '../../components/Text';
import { useRecipeSearch, useRecipesList } from '../../data/hooks';
import { RECIPE_CATEGORY_LABELS, type RecipeListItem } from '../../data/recipes';
import type { MainStackParamList, TabsParamList } from '../../navigation/types';
import { colors, typography, withAlpha } from '../../theme';

type Nav = NativeStackNavigationProp<MainStackParamList>;
type Route = RouteProp<TabsParamList, 'Recipes'>;

const SIDE = 20;
const ROW_RULE = withAlpha(colors.ink, 0.14);

/** "{total time} · {meal type}", leaving out whichever part is missing. */
function recipeMeta(item: RecipeListItem): string {
  const parts = [item.duration?.trim(), item.category ? RECIPE_CATEGORY_LABELS[item.category] : null];
  return parts.filter((p): p is string => !!p).join(' · ');
}

// ─── Pieces ───────────────────────────────────────────────────────────────────

/** 64×64, radius 16: the photo, or the missing-photo tile (Oat, Ink utensils 28). */
function Thumb({ uri }: { uri: string | null }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [uri]);
  if (!uri || failed) {
    return (
      <View style={[styles.thumb, styles.thumbEmpty]}>
        <Utensils size={28} color={colors.ink} strokeWidth={1.5} />
      </View>
    );
  }
  return <Image source={{ uri }} style={styles.thumb} resizeMode="cover" onError={() => setFailed(true)} />;
}

function RecipeRow({ item, onPress }: { item: RecipeListItem; onPress: () => void }) {
  const meta = recipeMeta(item);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={meta ? `${item.title}, ${meta}` : item.title}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Thumb uri={item.imageUrl} />
      <View style={styles.rowText}>
        <Text role="listTitle" numberOfLines={1}>
          {item.title}
        </Text>
        {meta ? (
          <Text role="countLabel" numberOfLines={1}>
            {meta}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

function AddButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Add a recipe"
      style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}
    >
      <Plus size={22} color={colors.ink} strokeWidth={2.2} />
    </Pressable>
  );
}

type HeaderProps = {
  count: number;
  /** False for an empty library: only the title row shows. */
  showSearch: boolean;
  searchQuery: string;
  onSearchChange: (text: string) => void;
  searchRef: React.Ref<TextInput>;
  /** Number of matches while a search has text; null otherwise. */
  resultCount: number | null;
  onAdd: () => void;
};

function ListHeader({
  count,
  showSearch,
  searchQuery,
  onSearchChange,
  searchRef,
  resultCount,
  onAdd,
}: HeaderProps) {
  return (
    <View>
      <View style={styles.titleRow}>
        <Text role="screenTitle" accessibilityRole="header" style={styles.title}>
          Recipes
        </Text>
        <AddButton onPress={onAdd} />
      </View>
      {showSearch && (
        <>
          <Text role="statusLine" style={styles.count}>
            {count === 1 ? '1 recipe' : `${count} recipes`}
          </Text>
          <View style={styles.search}>
            <Search size={18} color={colors.mute} strokeWidth={1.5} />
            <TextInput
              ref={searchRef}
              value={searchQuery}
              onChangeText={onSearchChange}
              placeholder="Search recipes or ingredients"
              placeholderTextColor={colors.mute}
              accessibilityLabel="Search recipes"
              returnKeyType="search"
              clearButtonMode="while-editing"
              autoCorrect={false}
              style={styles.searchInput}
            />
          </View>
          <Text role="listLabel" style={styles.sectionLabel}>
            {resultCount === null ? 'Recently added' : `${resultCount} ${resultCount === 1 ? 'result' : 'results'}`}
          </Text>
        </>
      )}
    </View>
  );
}

function EmptyLibrary({ onAdd }: { onAdd: () => void }) {
  return (
    <View style={styles.empty}>
      <Text role="emptyTitle">No recipes yet.</Text>
      <Text role="statusLine" style={styles.emptyBody}>
        Paste a link, snap a photo, or type one in.
      </Text>
      <Pressable
        onPress={onAdd}
        accessibilityRole="button"
        accessibilityLabel="Add a recipe"
        style={({ pressed }) => [styles.emptyButton, pressed && styles.pressedButton]}
      >
        <Text role="actionButton" numberOfLines={1} maxFontSizeMultiplier={1.3}>
          Add a recipe
        </Text>
        <ArrowRight size={20} color={colors.cream} strokeWidth={1.5} />
      </Pressable>
    </View>
  );
}

// Row placeholders while the library loads.
function ListSkeleton() {
  return (
    <View>
      {[0, 1, 2, 3, 4].map((i) => (
        <View key={i} style={styles.row}>
          <Skeleton width={64} height={64} borderRadius={16} />
          <View style={styles.rowText}>
            <Skeleton height={16} width="70%" />
            <Skeleton height={12} width="40%" />
          </View>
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
  const [searchQuery, setSearchQuery] = useState('');
  const searchRef = useRef<TextInput>(null);
  const [focusRequest, setFocusRequest] = useState(0);
  const { data: recipes, ready } = useRecipesList();

  // A Home link (search button or "Browse all") starts from the whole
  // library: it clears any search left from an earlier visit. Keyed on
  // `request` so a repeat tap re-applies it.
  const request = route.params?.request;
  useEffect(() => {
    const params = route.params;
    if (!params) return;
    setSearchQuery('');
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

  // One action for the "nothing matches" state: back to the whole library.
  const showAll = async () => {
    await Haptics.selectionAsync();
    setSearchQuery('');
  };

  // Search runs in SQL across title, tags, ingredient names and cook notes
  // (see searchRecipeIds) rather than over the in-memory titles this screen
  // holds. Ranked order only while searching — title hits first, then tag,
  // ingredient, notes. Array.sort is stable, so ties keep newest-first order.
  const filteredRecipes = searchResults
    ? recipes
        .filter((r) => searchResults.has(r.id))
        .sort((a, b) => (searchResults.get(a.id) ?? 0) - (searchResults.get(b.id) ?? 0))
    : recipes;

  const emptyLibrary = ready && recipes.length === 0;
  const showNoMatches = ready && recipes.length > 0 && filteredRecipes.length === 0;
  const searching = searchQuery.trim().length > 0 && searchResults !== null;

  // The nav "+" and this screen's "+" open the Import sheet on Link (its
  // default; an explicit `link` would also focus the field, as Home's door does).
  const openImport = () => navigation.navigate('Import');

  return (
    <>
      <StatusBar style="dark" />
      <View style={styles.root}>
        <FlatList
          data={ready ? filteredRecipes : []}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          ListHeaderComponent={
            <ListHeader
              count={recipes.length}
              showSearch={ready && !emptyLibrary}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              searchRef={searchRef}
              resultCount={searching ? filteredRecipes.length : null}
              onAdd={openImport}
            />
          }
          ListEmptyComponent={
            !ready ? (
              <ListSkeleton />
            ) : emptyLibrary ? (
              <EmptyLibrary onAdd={openImport} />
            ) : showNoMatches ? (
              <View style={styles.noMatches}>
                <Text role="statusLine" align="center">
                  No recipes match that search.
                </Text>
                <Pressable
                  onPress={showAll}
                  accessibilityRole="button"
                  hitSlop={8}
                  style={({ pressed }) => [styles.showAll, pressed && styles.pressed]}
                >
                  <Text role="linkButton" style={styles.underline}>
                    Show all recipes
                  </Text>
                </Pressable>
              </View>
            ) : null
          }
          renderItem={({ item }) => (
            <RecipeRow item={item} onPress={() => navigation.navigate('RecipeDetail', { recipeId: item.id })} />
          )}
          contentContainerStyle={{
            paddingHorizontal: SIDE,
            paddingTop: insets.top + 15,
            // The list scrolls under the floating nav; the last row clears it.
            paddingBottom: insets.bottom + CAPSULE_NAV_CLEARANCE,
          }}
        />
        {/* Opaque strip under the status bar: the header scrolls away with
            the list, and without this rows slid straight under the clock and
            the Dynamic Island. */}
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
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  title: {
    flex: 1,
  },
  addButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.oat,
    alignItems: 'center',
    justifyContent: 'center',
  },
  count: {
    marginTop: 6,
  },
  search: {
    marginTop: 20,
    minHeight: 48,
    borderRadius: 24,
    backgroundColor: colors.oat,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  searchInput: {
    flex: 1,
    minHeight: 48,
    paddingVertical: 0,
    fontFamily: typography.ingredientName.fontFamily,
    fontSize: 16,
    color: colors.ink,
  },
  sectionLabel: {
    marginTop: 28,
    marginBottom: 12,
  },
  row: {
    minHeight: 88,
    // 1 (rule) + 11.5 + 64 + 11.5 = 88.
    paddingVertical: 11.5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderTopWidth: 1,
    borderTopColor: ROW_RULE,
  },
  rowText: {
    flex: 1,
    gap: 4,
  },
  thumb: {
    width: 64,
    height: 64,
    borderRadius: 16,
    backgroundColor: colors.oat,
  },
  thumbEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
  pressedButton: {
    opacity: 0.85,
  },
  empty: {
    marginTop: 28,
    alignItems: 'flex-start',
  },
  emptyBody: {
    marginTop: 6,
  },
  emptyButton: {
    marginTop: 20,
    minHeight: 52,
    borderRadius: 26,
    paddingHorizontal: 24,
    backgroundColor: colors.terracotta,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  noMatches: {
    paddingVertical: 48,
    alignItems: 'center',
    gap: 8,
  },
  showAll: {
    minHeight: 44,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  underline: {
    textDecorationLine: 'underline',
  },
  statusBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.cream,
  },
});
