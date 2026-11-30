import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SectionLabel } from '../../components/SectionLabel';
import { Text } from '../../components/Text';
import { useRecipeDetail } from '../../data/hooks';
import { updateRecipe } from '../../data/recipes';
import type { MainStackParamList } from '../../navigation/types';
import { colors, radii, spacing } from '../../theme';

type Nav = NativeStackNavigationProp<MainStackParamList>;
type Route = RouteProp<MainStackParamList, 'EditRecipe'>;

/** One editable ingredient line. `key` is stable for React; `id` is the DB row, if any. */
type Line = { key: string; id?: string; amount: string; text: string };

// Name and prep edit as one field ("garlic, grated") and split on the first
// comma when saved, matching how the line reads on Recipe Detail.
function joinNamePrep(name: string, prep: string | null): string {
  return prep ? `${name}, ${prep}` : name;
}
function splitNamePrep(text: string): { name: string; prep: string | null } {
  const i = text.indexOf(',');
  if (i < 0) return { name: text.trim(), prep: null };
  return { name: text.slice(0, i).trim(), prep: text.slice(i + 1).trim() || null };
}

/**
 * Correct an imported recipe: title, time, servings and the ingredient list.
 * The parser gets things wrong (a stray unit, an ingredient out of order, a
 * missing amount) and until now the only fix was deleting the recipe.
 */
export function EditRecipeScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<Route>();
  const insets = useSafeAreaInsets();
  const { data: recipe } = useRecipeDetail(route.params.recipeId);

  const [title, setTitle] = useState('');
  const [duration, setDuration] = useState('');
  const [servings, setServings] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!recipe || loaded) return;
    setTitle(recipe.title);
    setDuration(recipe.duration);
    setServings(String(recipe.servings));
    setLines(
      recipe.ingredients.map((ing) => ({
        key: ing.id,
        id: ing.id,
        amount: ing.amount,
        text: joinNamePrep(ing.name, ing.prep),
      })),
    );
    setLoaded(true);
  }, [recipe, loaded]);

  const updateLine = (key: string, patch: Partial<Line>) =>
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const removeLine = (key: string) => setLines((prev) => prev.filter((l) => l.key !== key));
  const moveLine = (index: number, delta: -1 | 1) =>
    setLines((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  const addLine = () =>
    setLines((prev) => [...prev, { key: `new-${Date.now()}`, amount: '', text: '' }]);

  const servingsNumber = parseInt(servings, 10);
  const canSave =
    loaded && !saving && title.trim().length > 0 && Number.isFinite(servingsNumber) && servingsNumber > 0;

  const handleSave = async () => {
    if (!recipe || !canSave) return;
    setSaving(true);
    try {
      await updateRecipe(recipe.id, {
        title,
        duration,
        servings: servingsNumber,
        ingredients: lines.map((l) => ({ id: l.id, amount: l.amount, ...splitNamePrep(l.text) })),
      });
      navigation.goBack();
    } catch (e) {
      console.error('[editRecipe] save failed', e);
      Alert.alert("Couldn't save", 'Something went wrong. Please try again.');
      setSaving(false);
    }
  };

  return (
    <>
      <StatusBar style="dark" />
      <KeyboardAvoidingView style={styles.root} behavior="padding">
        <View style={[styles.header, { paddingTop: spacing.md }]}>
          <Pressable
            onPress={() => navigation.goBack()}
            accessibilityRole="button"
            hitSlop={8}
            style={styles.headerAction}
          >
            <Text role="body" color="oliveDark">Cancel</Text>
          </Pressable>
          <Text role="body" style={styles.headerTitle}>Edit Recipe</Text>
          <Pressable
            onPress={handleSave}
            disabled={!canSave}
            accessibilityRole="button"
            accessibilityState={{ disabled: !canSave }}
            hitSlop={8}
            style={[styles.headerAction, styles.headerActionRight]}
          >
            {saving ? (
              <ActivityIndicator color={colors.terracotta} />
            ) : (
              <Text role="body" color={canSave ? 'terracotta' : 'inkMuted'} style={styles.saveLabel}>
                Save
              </Text>
            )}
          </Pressable>
        </View>

        {!loaded ? (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.terracotta} />
          </View>
        ) : (
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xxl }]}
          >
            <Field label="TITLE">
              <TextInput
                value={title}
                onChangeText={setTitle}
                style={[styles.input, styles.titleInput]}
                multiline
                placeholder="Recipe name"
                placeholderTextColor={colors.inkMuted}
                accessibilityLabel="Recipe title"
              />
            </Field>

            <View style={styles.row}>
              <View style={styles.rowItem}>
                <Field label="TIME">
                  <TextInput
                    value={duration}
                    onChangeText={setDuration}
                    style={styles.input}
                    placeholder="30 min"
                    placeholderTextColor={colors.inkMuted}
                    accessibilityLabel="Total time"
                  />
                </Field>
              </View>
              <View style={styles.rowItem}>
                <Field label="SERVINGS">
                  <TextInput
                    value={servings}
                    onChangeText={(t) => setServings(t.replace(/[^0-9]/g, ''))}
                    style={styles.input}
                    keyboardType="number-pad"
                    placeholder="4"
                    placeholderTextColor={colors.inkMuted}
                    accessibilityLabel="Servings"
                  />
                </Field>
              </View>
            </View>

            <View style={{ height: spacing.lg }} />
            <SectionLabel>INGREDIENTS</SectionLabel>
            <View style={{ height: spacing.sm }} />
            <Text role="caption" color="oliveDark">
              Amount on the left, then the ingredient. Add a comma for prep: “garlic, grated”.
            </Text>
            <View style={{ height: spacing.md }} />

            {lines.map((line, index) => (
              <View key={line.key} style={styles.lineRow}>
                <TextInput
                  value={line.amount}
                  onChangeText={(t) => updateLine(line.key, { amount: t })}
                  style={[styles.input, styles.amountInput]}
                  placeholder="Amount"
                  placeholderTextColor={colors.inkMuted}
                  multiline
                  accessibilityLabel={`Ingredient ${index + 1} amount`}
                />
                <TextInput
                  value={line.text}
                  onChangeText={(t) => updateLine(line.key, { text: t })}
                  style={[styles.input, styles.nameInput]}
                  placeholder="Ingredient"
                  placeholderTextColor={colors.inkMuted}
                  multiline
                  accessibilityLabel={`Ingredient ${index + 1}`}
                />
                <View style={styles.lineActions}>
                  <SmallIcon
                    icon={ArrowUp}
                    label={`Move ingredient ${index + 1} up`}
                    disabled={index === 0}
                    onPress={() => moveLine(index, -1)}
                  />
                  <SmallIcon
                    icon={ArrowDown}
                    label={`Move ingredient ${index + 1} down`}
                    disabled={index === lines.length - 1}
                    onPress={() => moveLine(index, 1)}
                  />
                  <SmallIcon
                    icon={X}
                    label={`Remove ingredient ${index + 1}`}
                    onPress={() => removeLine(line.key)}
                  />
                </View>
              </View>
            ))}

            <Pressable
              onPress={addLine}
              accessibilityRole="button"
              style={({ pressed }) => [styles.addLine, pressed && { opacity: 0.7 }]}
            >
              <Plus size={18} color={colors.terracotta} strokeWidth={2} />
              <Text role="body" color="terracotta" style={styles.saveLabel}>Add ingredient</Text>
            </Pressable>
          </ScrollView>
        )}
      </KeyboardAvoidingView>
    </>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.field}>
      <SectionLabel>{label}</SectionLabel>
      <View style={{ height: spacing.xs }} />
      {children}
    </View>
  );
}

function SmallIcon({
  icon: Icon,
  label,
  onPress,
  disabled = false,
}: {
  icon: typeof X;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      hitSlop={4}
      style={({ pressed }) => [styles.smallIcon, pressed && { opacity: 0.6 }]}
    >
      <Icon size={16} color={disabled ? colors.oat : colors.oliveDark} strokeWidth={2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.cream,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.base,
    paddingBottom: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(31, 28, 25, 0.12)',
  },
  headerAction: {
    minWidth: 64,
    minHeight: 44,
    justifyContent: 'center',
  },
  headerActionRight: {
    alignItems: 'flex-end',
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontFamily: 'Inter_600SemiBold',
    fontWeight: '600',
  },
  saveLabel: {
    fontFamily: 'Inter_600SemiBold',
    fontWeight: '600',
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    padding: spacing.lg,
  },
  field: {
    marginBottom: spacing.base,
  },
  input: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.oat,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 44,
    fontFamily: 'Inter_400Regular',
    fontSize: 16,
    color: colors.ink,
  },
  titleInput: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 18,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  rowItem: {
    flex: 1,
  },
  lineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  // Wraps rather than truncating "2 tablespoons".
  amountInput: {
    width: 132,
  },
  nameInput: {
    flex: 1,
  },
  lineActions: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
  },
  smallIcon: {
    width: 28,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 44,
    marginTop: spacing.sm,
  },
});
