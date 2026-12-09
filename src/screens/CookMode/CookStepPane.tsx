import { LinearGradient } from 'expo-linear-gradient';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../components/Text';
import type { MeasurementSystem } from '../../data/preferences';
import type { RecipeDetail } from '../../data/recipes';
import {
  convertInlineAmounts,
  convertLeadingAmount,
  scaleAmount,
  scaleInlineAmounts,
} from '../../lib/units';
import type { CookPalette } from '../../theme';
import { CookIngredientChip, type CookIngredientChipProps } from './CookIngredientChip';
import { CookTimerToken } from './CookTimerToken';
import type { CookStepType } from './textSize';
import type { TimerState } from './useTimerManager';

type RecipeStep = RecipeDetail['steps'][number];

export type CookStepPaneProps = {
  step: RecipeStep;
  /** The following step, used for the NEXT card. Undefined on the last step. */
  nextStep: RecipeStep | undefined;
  palette: CookPalette;
  /** Step text type for the Aa size and Dynamic Type (lib/cookTextSize). */
  stepType: CookStepType;
  reduceMotion: boolean;
  timers: Record<string, TimerState>;
  onTimerPress: (timerId: string, label: string, durationSeconds: number) => void;
  /** Chips are stored as display strings, so conversion happens at render. */
  system: MeasurementSystem;
  /** Session-only serving multiplier; 1 means unscaled. */
  scale: number;
};

/**
 * A chip's stored display string ("2 tbsp olive oil") rendered for the current
 * session: scaled first, then converted. That order matters — scaleAmount emits
 * cooking fractions that convertLeadingAmount can read back, not the reverse.
 */
function displayChip(text: string, system: MeasurementSystem, scale: number): string {
  return convertLeadingAmount(scaleAmount(text, scale), system);
}

/**
 * Step prose gets the same treatment as the chips beside it — a chip reading
 * "30 ml olive oil" next to a sentence saying "2 tablespoons" is worse than no
 * conversion at all. The inline scanner is narrower than the chip parser and
 * leaves anything it can't vouch for untouched.
 */
function displayStepText(text: string, system: MeasurementSystem, scale: number): string {
  return convertInlineAmounts(scaleInlineAmounts(text, scale), system);
}

export function stepToPlainText(
  step: RecipeStep,
  system: MeasurementSystem,
  scale: number,
): string {
  return step.segments
    .map((seg) => {
      if (seg.type === 'text') return displayStepText(seg.content, system, scale);
      if (seg.type === 'ingredient') {
        const display = step.ingredients.find((x) => x.id === seg.ingredientId)?.display;
        // Same treatment the chips get, so the NEXT preview can't disagree
        // with the step it is previewing.
        return display ? displayChip(display, system, scale) : '';
      }
      return step.timers.find((x) => x.id === seg.timerId)?.label ?? '';
    })
    .join('');
}

/** Step ingredients that no inline segment names. */
function unnamedIngredients(step: RecipeStep) {
  const named = new Set(
    step.segments.flatMap((seg) => (seg.type === 'ingredient' ? [seg.ingredientId] : [])),
  );
  return step.ingredients.filter((ing) => !named.has(ing.id));
}

// Punctuation that belongs to the word before it. A step is laid out one word
// per flex item, so a text segment starting ", 1-3 tbsp" after a chip put the
// comma in its own item: a gap before it ("onions ,") and, at a line end, a
// comma starting the next line.
const TRAILING_PUNCTUATION = /^[,.;:!?)\]’”…]/;

function renderStepBody(
  step: RecipeStep,
  props: Pick<
    CookStepPaneProps,
    'palette' | 'stepType' | 'reduceMotion' | 'timers' | 'onTimerPress' | 'system' | 'scale'
  >,
  availableWidth: number,
): React.ReactNode[] {
  const { palette, stepType, reduceMotion, timers, onTimerPress, system, scale } = props;
  const nodes: React.ReactNode[] = [];
  // Dynamic Type is already in stepType (it scales up from the Aa size and
  // never below it), so the text itself doesn't scale again.
  const word = (key: string, text: string) => (
    <Text
      key={key}
      role="cookStep"
      color={palette.text}
      style={{
        fontSize: stepType.fontSize,
        lineHeight: stepType.lineHeight,
        letterSpacing: stepType.letterSpacing,
      }}
      allowFontScaling={false}
    >
      {text}
    </Text>
  );

  step.segments.forEach((seg, segIdx) => {
    if (seg.type === 'text') {
      const words = displayStepText(seg.content, system, scale).split(/\s+/).filter(Boolean);
      words.forEach((w, wIdx) => {
        const node = word(`text-${segIdx}-${wIdx}`, w);
        if (wIdx === 0 && nodes.length > 0 && TRAILING_PUNCTUATION.test(w)) {
          // Glue to the previous item (a chip, a timer or a word) so they
          // wrap as one and sit flush. A chip sizes itself to the line, so it
          // is told to leave room for the punctuation (about half an em per
          // mark, which covers Inter's widest), or the pair would overrun the
          // column; a timer shrinks and wraps inside the group's width.
          let prev = nodes.pop();
          if (React.isValidElement<CookIngredientChipProps>(prev) && prev.type === CookIngredientChip) {
            const reserve = Math.ceil(stepType.fontSize * 0.5 * w.length);
            prev = React.cloneElement(prev, {
              availableWidth: Math.max(0, availableWidth - reserve),
            });
          }
          nodes.push(
            <View key={`glue-${segIdx}`} style={styles.glued}>
              {prev}
              {node}
            </View>,
          );
        } else {
          nodes.push(node);
        }
      });
      return;
    }
    if (seg.type === 'ingredient') {
      const ing = step.ingredients.find((x) => x.id === seg.ingredientId);
      nodes.push(
        <CookIngredientChip
          key={`ing-${segIdx}`}
          label={ing ? displayChip(ing.display, system, scale) : ''}
          colors={palette.chip}
          type={stepType}
          availableWidth={availableWidth}
        />,
      );
      return;
    }
    const timer = step.timers.find((x) => x.id === seg.timerId);
    if (!timer) return;
    const state = timers[timer.id];
    nodes.push(
      <CookTimerToken
        key={`timer-${segIdx}`}
        phrase={timer.label}
        status={state?.status ?? 'idle'}
        remainingSeconds={state?.remainingSeconds ?? 0}
        colors={palette.timer}
        type={stepType}
        reduceMotion={reduceMotion}
        onPress={() => onTimerPress(timer.id, timer.label, timer.durationSeconds)}
      />,
    );
  });
  return nodes;
}

/** The NEXT and YOU'LL NEED cards: same surface, small caps label, 16pt text. */
function CookCard({
  label,
  palette,
  children,
}: {
  label: string;
  palette: CookPalette;
  children: React.ReactNode;
}) {
  return (
    <View style={[styles.card, { backgroundColor: palette.card.background }]}>
      <Text role="sectionLabel" color={palette.card.label} maxFontSizeMultiplier={1.3}>
        {label}
      </Text>
      <View style={styles.cardGap} />
      {children}
    </View>
  );
}

/**
 * One step's content — the column that slides horizontally during swipe
 * navigation. Extracted from CookModeView so the carousel can mount the
 * previous, current, and next steps simultaneously. The step text (and the
 * YOU'LL NEED card) scroll in the pane's own vertical ScrollView, with a bottom
 * fade that ends above the NEXT card. The NEXT card sits below the scroll area,
 * 36 above the controls, and is not rendered on the last step.
 */
export function CookStepPane(props: CookStepPaneProps) {
  const { step, nextStep, palette, system, scale } = props;
  const unnamed = unnamedIngredients(step);
  // The text column's width, so a long chip knows how much line it has.
  const [bodyWidth, setBodyWidth] = useState(0);
  return (
    <View style={styles.pane}>
      <View style={styles.scrollArea}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollInner}
          showsVerticalScrollIndicator={false}
        >
          {/* Step body — flex-wrap layout. RN's inline-Pressable-in-Text
              rendering is unreliable (the timer token anchors to the text
              baseline and forces its line taller, breaking the flow above
              it). Splitting each text segment into per-word <Text> items
              lets words wrap individually inside a flex row, and chips and
              timer tokens become ordinary flex items exactly one row tall. */}
          <View
            style={[styles.stepBody, { columnGap: props.stepType.columnGap }]}
            onLayout={(e) => setBodyWidth(Math.floor(e.nativeEvent.layout.width))}
          >
            {renderStepBody(step, props, bodyWidth)}
          </View>

          {/* Ingredients the step uses without naming them ("heat the oil",
              "combine all of the dressing ingredients"). The importer lists
              them on the step with no inline segment; list them here so the
              amount is still on screen. */}
          {unnamed.length > 0 && (
            <View style={styles.needCard}>
              <CookCard label="YOU'LL NEED" palette={palette}>
                {unnamed.map((ing) => (
                  <Text
                    key={`uses-${ing.id}`}
                    role="cookCardBody"
                    color={palette.card.text}
                    maxFontSizeMultiplier={1.4}
                  >
                    {displayChip(ing.display, system, scale)}
                  </Text>
                ))}
              </CookCard>
            </View>
          )}
        </ScrollView>

        {/* Bottom fade — hints at scroll overflow. transparent -> background,
            ending at the bottom of the scroll area, so it never covers the
            NEXT card. pointerEvents none keeps scrolling live. */}
        <LinearGradient pointerEvents="none" colors={palette.fade} style={styles.fade} />
      </View>

      {nextStep ? (
        <View style={styles.nextCard}>
          <CookCard label="NEXT" palette={palette}>
            <Text role="cookCardBody" color={palette.card.text} numberOfLines={3} maxFontSizeMultiplier={1.3}>
              {stepToPlainText(nextStep, system, scale)}
            </Text>
          </CookCard>
        </View>
      ) : null}
    </View>
  );
}

const SIDE = 24;
const FADE_HEIGHT = 32;

const styles = StyleSheet.create({
  pane: {
    flex: 1,
    // The NEXT card (or, on the last step, the scroll area) ends 36 above the
    // controls.
    paddingBottom: 36,
  },
  scrollArea: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollInner: {
    paddingHorizontal: SIDE,
    // The last line scrolls clear of the fade before the scroll area ends.
    paddingBottom: FADE_HEIGHT,
  },
  fade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: FADE_HEIGHT,
  },
  stepBody: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    // columnGap is set per text size (about a quarter em). rowGap stays 0 —
    // each word carries its own line height, so wrapped rows keep the step
    // text's rhythm.
    rowGap: 0,
  },
  glued: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: '100%',
  },
  needCard: {
    marginTop: 24,
  },
  nextCard: {
    marginTop: 16,
    marginHorizontal: SIDE,
  },
  card: {
    borderRadius: 22,
    paddingVertical: 18,
    paddingHorizontal: 20,
  },
  cardGap: {
    height: 8,
  },
});
