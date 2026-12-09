# Mesa — Bug Log

Running log for the pre-launch bug-hunting stage. One row per bug. Keep it terse — this is a tracker, not a writeup.

**Workflow:** New bugs go in the table at the top. When fixed, move the row to the Resolved log at the bottom (don't delete — the history is useful for spotting regressions). The audit's "bugs noticed in passing" section lands here.

**ID convention:** `MESA-NNN`, incrementing. Don't reuse numbers.

---

## How to triage

**Severity:**
- `S1` — Crash, data loss, or core flow blocked (Import → Prep → Cook → Post-Cook). Fix before next build.
- `S2` — Feature broken or wrong, but flow continues / has a workaround.
- `S3` — Cosmetic, polish, theming drift, minor copy.

**Status:** `OPEN` → `IN PROGRESS` → `FIXED in code, verify on device` → `FIXED` (verified on-device) → moved to Resolved.
Also: `WONTFIX` (with a reason) and `CANT-REPRO`.

**Area** (keep consistent for filtering): `Import` · `CookMode` · `PrepMode` · `Home` · `Recipes` · `RecipeDetail` · `Profile` · `Onboarding` · `PostCook` · `Affiliate` · `Nav` · `Theme` · `Backend` · `Build`

---

## Open Bugs

| ID | Sev | Area | Summary | Repro / Trigger | Suspected cause | Criterion | Status |
|----|-----|------|---------|-----------------|-----------------|-----------|--------|
| — | — | — | No open bugs. | — | — | — | — |

> **Launch-blocking gates: both clear.** MESA-012 (JWT verification) and MESA-013 (privacy policy) are resolved — see the Resolved Log. No launch-blocking gates remain open.
> **Criterion** = the ACCEPTANCE_CRITERIA.md ID if the bug maps to one, else `—`.
> No still-MISSING features: library search covers titles, tags, ingredients and notes (3.2), and photo and typed-text import shipped in Round B (3.3). The on-device checklist is `docs/DEVICE_TEST_PLAN.md`.

---

## Quick-add template

Copy this when logging a bug away from the table:

```
ID:        MESA-
Severity:  S1 / S2 / S3
Area:      
Summary:   (one line — what's wrong)
Repro:     1. … 2. … 3. → observed vs expected
Device:    (simulator / which iPhone + iOS version)
Build:     (e.g. Build 7, v1.0.0)
Criterion: (ACCEPTANCE_CRITERIA id or —)
Notes:     
```

The two fields people skip and then regret: **Repro** (exact steps + what you expected vs. saw) and **Build** (which build it appeared on — essential for confirming a fix and catching regressions).

---

## Watch list — known-fragile areas

Not bugs yet, but the spots most likely to break based on the build history and validation report. Re-check these after any change touching them:

- **Cook Mode timer pill rendering** — uses flex-wrap segments, not inline View-in-Text. Wrapping/layout regresses easily on long step sentences.
- **Inline ingredient chips** (`CookIngredientChip`) — a tinted chip inside the step sentence: dark theme Cream 10% on Ink with the amount in Clay (6.13:1) and the name in Cream; light theme Oat on Cream with the amount in Terracotta and the name in Ink. Each chip is one flex item that never breaks across lines, and punctuation glues to it. Chips follow the step's text size (the Aa button). A chip wider than the line shrinks to 85% of the step size, then wraps inside the chip (`fitChip` in `lib/cookTextSize.ts`; iOS's own shrink-to-fit ignores a minimum scale on the new architecture, so the chip measures itself). Verify chips don't break sentence flow, clip or flash at the wrong size on long steps and at the largest Dynamic Type.
- **Cook Mode swipe + Aa text size (Round 3a, animated in Round 3a-anim)** — swipe-to-navigate uses **`react-native-gesture-handler` + `react-native-reanimated@~4.1.1`**, and the step transition is an **animated slide** (280ms, `Easing.out(Easing.cubic)`), interactive during the drag. Step content is a 3-pane carousel (prev/current/next, absolutely positioned at ∓1 screen width) in `CookStepPane.tsx`, translated by a single shared value in `CookModeView.tsx`.
  - **Babel: `react-native-worklets/plugin` MUST stay LAST in `babel.config.js` plugins.** Reanimated 4 moved the plugin out of `react-native-reanimated/plugin` (that was v3). It rewrites worklet bodies and must see every other transform's output — a plugin added after it breaks animations at runtime with **no build error**.
  - **`react-native-worklets@0.8.3` is a transitive native dependency** — required peer of Reanimated 4, present in `node_modules` but **not listed in `package.json`**. `expo install --check` accepts this. If autolinking ever misses it, add it explicitly rather than downgrading Reanimated.
  - **First local run after pulling this change needs `npx expo start -c`** (stale Metro cache + new Babel plugin = confusing runtime failures).
  - Fragile spots: horizontal-swipe vs. vertical-scroll inside each pane's `ScrollView` (disambiguated by `activeOffsetX`/`failOffsetY`; if they fight, swap to RNGH's `ScrollView` or add `simultaneousWithExternalGesture`); timer-chip taps being eaten by the pan; a one-frame flash at the index swap if the `translateX` reset ever moves out of the `useLayoutEffect` keyed on `stepIndex`; an over-swipe on the last step must NOT finish the cook (guarded — finishing stays the button). Three ScrollViews now mount per step instead of one — watch performance on older devices.
  - The Aa button cycles the step size 24 → 28 → 32 (Regular, Large, Extra large); chips follow it. Dynamic Type compounding is capped at 1.4×. The choice persists via AsyncStorage (`mesa.cookmode.textSize`); an old M/L/XL value carries over as 24/28/32. Needs a native dev build to run (gesture-handler **and** Reanimated are native modules) — Metro reload won't exercise it.
- **Post-cook navigation** — `navigation.reset()` with nested state. Easy to land on the wrong screen or lose the back stack. Since Round C, Finish always pushes Post-Cook (the stored rating-prompt setting is ignored and its skip path is gone).
- **Timer chime audio mode** (`useTimerManager.ts`) — `playsInSilentMode: false` with `interruptionMode: 'mixWithOthers'` (iOS ambient category): the chime follows the ring/silent switch and plays over the user's music without ducking it. expo-audio **rejects** `duckOthers` with silent mode off and the whole `setAudioModeAsync` call fails (logged as "[timer] failed to configure audio mode"), so don't "restore" ducking without also playing through silent.
- **Import link errors** — the app checks a link before sending it (`extractUrl` in `hooks/useClipboardUrl.ts`, then `isValidRecipeLink`), and the error sheet picks its copy from the service's message (`classifyLinkFailure` in `lib/importErrors.ts`). That classification keys on the Edge Function's wording ("We couldn't load that page…", "That doesn't look like a valid URL."): if the server copy changes, those cases fall back to "No recipe found." Change both together.
- **Import → Edge Function path** — Claude Haiku parse. Fails silently if Supabase is paused (free tier) or the page is unparseable. Check error states, not just happy path.
- **Supabase auto-pause** — free tier pauses ~7 days idle; silently breaks image loads + imports. If "images won't load" appears, check project status FIRST before chasing a code bug.
- **Theme drift** — retired tokens sneaking back in via copy-paste: the V1 colors (the old dark green Cook Mode surface, Olive, Sage, `#A85D3B`, `#b34519`, `#fffbf4`) and fonts (Plus Jakarta Sans, DM Sans). The V2 palette is Cream, Oat, Clay, Terracotta, Mute, Ink and White (`src/theme/colors.ts`).
- **Sentry + privacy manifests (release config)** — `@sentry/react-native` is a native module, so any build that adds it needs a **new development client** (Metro reload won't pick it up). It only reports from release builds with `EXPO_PUBLIC_SENTRY_DSN` baked in (set per profile in EAS); source maps upload at build time via `SENTRY_AUTH_TOKEN` (EAS secret). In `app.json` the local `withShareExtensionPrivacyManifest` plugin **must stay listed before `expo-share-extension`** (it adds a file to the extension target that the other plugin creates; it throws if the target is missing), and `@sentry/react-native` should stay last. `babel.config.js` strips `console.log/info/debug` in production only; `react-native-worklets/plugin` must still be last. After changing any of this, run `npx expo prebuild --platform ios --no-install` in a scratch copy and check both `PrivacyInfo.xcprivacy` files.
- **`verify_jwt = true`** (re-enabled, MESA-012) — the import path now depends on the client shipping the **legacy JWT anon key** (`eyJ...`). If a build is ever cut with a publishable key (`sb_publishable_*`), the gateway rejects it as `UNAUTHORIZED_INVALID_JWT_FORMAT` and imports break with no app-side code change. Check `EXPO_PUBLIC_SUPABASE_ANON_KEY` in the EAS env first if imports start 401ing.

---

## Resolved Log

Move fixed rows here. Keep newest at top.

**"FIXED in code, verify on device"** means the fix is committed but hasn't been checked on a real iPhone yet. Treat those rows as the verification checklist for the next build; once confirmed, change the build column to the build number.

| ID | Sev | Area | Summary | Fixed in build | Fix note |
|----|-----|------|---------|----------------|----------|
| MESA-011 | S3 | Home | Greeting recomputed `new Date()` on every render, so it never ticked over | FIXED in code, verify on device | The greeting now comes from a time value (`useGreetingTime`) that refreshes when Home gains focus and once a minute while focused, and only re-renders when the greeting text would change. Formatting lives in `lib/greeting.ts` with Deno tests. The greeting reads "Morning", "Afternoon" or "Evening", then the saved first name if there is one ("Evening, Sam. Where to?"); the name is set in Onboarding 3 or Profile → Name (Round C). Check: open Home at 11:59, wait past noon, it should read "Afternoon…" without leaving the screen; background and return, it should be right on focus. |
| MESA-008 | S3 | Theme | Clay used as section-label text (app-wide) + Sun icon — fails WCAG AA (2.48:1 on Cream) | CLOSED — superseded by the V2 palette | Section labels are Mute (6.62:1 on Cream) or Terracotta (6.97:1); the Cook Mode Sun/Moon icons use the control icon color. Clay appears as text only on Ink (6.13:1): Cook Mode dark chip amounts and card labels, and the "MESA" label in Onboarding 2. The old onboarding "STEP 1" label and its dark-green background are gone (Round C onboarding). |
| MESA-010 | S3 | CookMode | Light-mode step number rendered in Clay (fails AA) | FIXED in code, verify on device | `stepNumberColor` is Terracotta in the light theme (Round 2). Check Cook Mode in light. |
| MESA-009 | S2 | Theme | Terracotta primary CTA on the old dark-green Cook Mode surface (2.22:1 fail) | CLOSED — superseded by the V2 palette | The dark-green surface is retired. Cook Mode dark is Ink; Next/Finish is a Terracotta pill with a Cream label (6.97:1) in both themes (`cookPalettes` in `src/theme/cookPalette.ts`). Post-Cook is always Cream. The `cookPrimary` variant from Round 2 and MESA-014's per-theme switch no longer exist. |
| MESA-007 | S2 | Affiliate | More than 2 affiliate cards render in Prep Mode + Recipe Detail | CLOSED — affiliates are off | Affiliate links are switched off for launch (`AFFILIATES_ENABLED = false` in `lib/constants.ts`), so no cards render anywhere. Prep Mode no longer has affiliate cards at all. If the flag is turned back on, Recipe Detail and Post-Cook still cap at 2 (`.slice(0, 2)`); check a recipe with 3+ tools then. |
| MESA-006 | S3 | Recipes | Empty-state copy promised "take a photo / enter manually" — neither was built | FIXED in code, verify on device | Empty-state copy corrected (Round 1). |
| MESA-005 | S2 | Onboarding | Aha-moment CTA labels swapped vs. behavior (primary loaded the sample; "Use our sample…" link skipped) | FIXED in code, verify on device | Labels and behavior now agree (Round 1). |
| MESA-004 | S3 | Home | "Worth a try" row implied discovery but showed the user's own library | CLOSED — superseded by the Home redesign | Home no longer has the row or the "Your bank" grid. It shows door rows: "Cook again" and "Try new" (a never-cooked recipe from the user's own library, labelled as such), "Browse all", and the import doors ("Paste a link", "Snap a photo", "Type it in"). Nothing on Home implies discovery. |
| MESA-003 | S2 | Home | Hero "Last Cooked" also showed as the first "In your Bank" card (duplicate) | CLOSED — superseded by the Home redesign | The hero and the bank grid are gone. "Cook again" comes from cook history and "Try new" only picks a never-cooked recipe, so the same recipe can't appear twice on Home. |
| MESA-014 | S2 | CookMode | Light-mode "Next Step" button invisible — Cream fill on the Cream background (1:1 contrast) | Build 9 | **Regression introduced by the MESA-009 fix**: `cookPrimary` (Cream fill / dark-green text, built for the old dark-green surface) was hardcoded at the call site instead of branching per appearance, so light mode rendered background-on-background. Added `primaryButtonVariant` to the Cook Mode theme table (`CookModeView.tsx`) — light → `primary` (Terracotta `#8A3A1E` fill), dark → `cookPrimary` (unchanged). "← Previous" already correct (Oat/Ink) in both modes. `tsc` clean. Commit `43f5bd4`. **Verified on-device on Build 9 — Terracotta on Cream, fully visible.** |
| MESA-013 | S1 | Profile | No privacy policy link in-app — App Store submission requirement | Build 9 | Privacy policy live at <https://mesa-marketing-one.vercel.app/privacy> with footer link. Fixed in the **marketing repo** (commit `7546d49`), not this repo — no app-side code change. Closes launch-blocking gate 7.3. |
| MESA-012 | S1 | Backend | `verify_jwt = false` in `supabase/config.toml` — must revert to legacy JWT keys before external beta | Build 8 | Root cause was the client env, not the function: EAS production carried a publishable key (`sb_publishable_*`) the gateway rejects as `UNAUTHORIZED_INVALID_JWT_FORMAT`. With the legacy JWT anon key (`eyJ...`) restored and baked into Build 8, set `verify_jwt = true` (`supabase/config.toml`) and redeployed `import-recipe`. Verified: `curl` with **no** auth header → `401 UNAUTHORIZED_NO_AUTH_HEADER`; same call with the anon key → `200`; live import from Build 8 on TestFlight succeeds. Client path audited unchanged — `supabase.functions.invoke` attaches `Authorization` automatically. Anthropic API cost exposure re-gated. |
| MESA-002 | S2 | Nav | Component Showcase (dev gallery) reachable in shipping build | Build 8 | Gated the Profile entry point behind `__DEV__` so it renders in dev builds only. Route left registered in `MainNavigator` (unreachable with no entry point and no deep link). `tsc` clean. **Verified on the Build 8 release/TestFlight build — the Showcase link is absent.** |
| MESA-001 | S2 | Build | Watch-list claimed a "Round 3a-anim" added Reanimated for a swipe **slide** transition + a "Babel plugin must stay LAST" requirement — none of that exists | doc (this edit) | Verified: no `react-native-reanimated` in `package.json`, `node_modules`, or `babel.config.js`; no such commit. Round 3a swipe is gesture-handler-only with an **instant** (not slide) transition. Corrected the watch-list entry. Risk if left: someone "restores" a Reanimated Babel plugin with no Reanimated installed → broken build (would've been S1), or wastes time chasing a slide-transition bug that can't exist. **Superseded by Round 3a-anim** — Reanimated 4 and the slide transition were subsequently built for real; this row describes the state as of the doc fix only. See the current watch-list entry. |

---

## Oct 29 UI/UX audit fixes (Simulator-verified, not yet on device)

Fixed in the working tree on `post-audit-fixes`. Typecheck clean, 170 unit tests pass.

- **Data:** Home category counts read legacy `tag` as well as `category` (`lib/categories.ts`), so Breakfast/Dessert/Sides match the cards and filters. Profile "Recipes" now counts the library (was distinct cooked recipes). "Under 30 min" is strict (< 30).
- **Import:** no paste-permission prompt on open (`hasUrlAsync` + system paste button). Duplicate URLs open the saved recipe instead of importing twice (`lib/sourceUrl.ts`). Sheet uses ✕; Camera and Photos are separate buttons.
- **Edit Recipe:** new screen (⋯ menu): title, time, servings, ingredients (edit, reorder, add, remove).
- **Layout:** opaque status-bar strip on Recipes/Profile; Recipe Detail has a full-width title, compact bar after scroll, pinned Start Prep/Cooking, all ingredients shown, drawn bullets, no leading-space indent.
- **Recipes:** odd counts keep the last card half width; Home filters scroll their pill into view; "Show all recipes" on empty filter; white cards.
- **Scaling:** stepper shows the count; presets are ½× / 1× / 2×.
- **Prep:** "Chop strips bacon" → "Chop bacon"; tasks show amounts; leading knife verbs ("shredded carrots") create tasks; banner inset.
- **Cook Mode** (as of Oct 29; the screen has since been rebuilt, see the watch list): punctuation sticks to chips; visible exit; moon/sun toggle; text-size button; outlined Previous on the dark theme; "Last step" copy; unnamed step ingredients shown as "You'll need" chips (needs Edge Function deploy + re-import). Today: an "Exit" label top left, the Aa button (24/28/32) and the sun/moon toggle top right, Ink (dark) or Cream (light), a Previous chevron and a Terracotta Next/Finish pill at the bottom.
- **Post-Cook:** keeps Cook Mode's dark/light; ✕ saves an entered rating/note; affiliate line only with links.
- **Profile:** initial avatar; "Cooked" replaces "0 Collections"; Dietary "None" selected when empty; Privacy policy row; app version. (Superseded in Round C: no avatar or preference rows; see ACCEPTANCE_CRITERIA 3.6.)
- **Home:** empty tiles and chips hidden; "Never cooked" uses a sparkle icon.

Server changes in `supabase/functions/import-recipe` (prep tasks from names, "strips" unit, implied step ingredients) take effect after `supabase functions deploy import-recipe`.
