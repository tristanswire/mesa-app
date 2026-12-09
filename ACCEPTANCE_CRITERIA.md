# Mesa — V1 Acceptance Criteria

**Purpose:** Single source of truth for what Mesa V1 *is*. Used to audit what's built vs. missing/regressed, and as the verification target for any automated build loop.

**How to read the confidence levels:**
- 🟢 **Structural** — verifiable by reading code/config. An audit can report these with high confidence.
- 🟡 **Behavioral** — requires the code path to actually work. An audit can only assess "looks implemented / partial / not found," NOT "confirmed working." These need manual runtime testing to truly close.

**Audit output convention:** For each criterion, report one of:
- `PASS` — built and correct
- `SUSPECT` — built but something looks off / can't be confirmed from code
- `MISSING` — not found / not implemented
- `REGRESSED` — was supposed to be there, evidence it broke
- `OUT-OF-SCOPE-LEAK` — V1.1+ feature that crept into V1

---

## 0. Scope Boundary

These define the edges of V1. Half of "what's needed" is confirming nothing out-of-scope leaked in.

### 0.1 In scope (V1)
- 🟢 Guest-only — no account required to use the app
- 🟢 Local-first: Expo SQLite + Drizzle ORM is the source of truth. Recipes live only on the phone, so Profile offers a Markdown export (3.6.5)
- 🟢 Affiliate-only monetization (Amazon, tag `cookwithmesa-20`), surfaced ONLY in Recipe Detail (Tools) and Post-Cook (Prep Mode has no tools section since Round A). **Off for V1** behind `AFFILIATES_ENABLED` (§4), to be revisited after Amazon mobile app approval: V1 launches with no affiliate surface
- 🟢 The 12 canonical screens (see §3)

### 0.2 Explicitly OUT of scope — flag as OUT-OF-SCOPE-LEAK if present and wired
- 🟢 No account/auth gating the core flow (Supabase auth deferred to V1.1)
- 🟢 No cross-device sync
- 🟢 No subscription / Plus tier / paywall
- 🟢 No Planner tab (V1.1)
- 🟢 No grocery list
- 🟢 No voice navigation
- 🟢 No Store tab anywhere in navigation

> Note: a "Manage subscription" row appears in the Profile mock (screen 06). Since V1 has no subscription, the audit should flag whether this row is present and whether it links to anything real. Expected: either absent, or present-but-inert pending a decision.

---

## 1. Navigation & Architecture (🟢 Structural)

| ID | Criterion | Status |
|----|-----------|--------|
| 1.1 | Bottom nav has exactly 3 tabs: Home / Recipes / Profile | |
| 1.2 | No Import tab and no Store tab in the tab bar | |
| 1.3 | Import is a transparent modal (the Import sheet, 3.3) over the current screen. Entry points: the capsule nav's trailing "+" segment (44×44 Oat circle, Ink "+", after a divider; label "Add a recipe"; visible on Home, Recipes and Profile) and the Recipes header "+" open it on Link; Home's first-run doors open Link (field focused), Photo or Type; the empty-library "Add a recipe" button opens Link; the share extension link (`mesa://import?prefilledUrl=…`) opens Link with the URL filled in, with Tabs under it even on a cold start (`initialRouteName: 'Tabs'` in `linking.ts`). Onboarding has no Import entry point (3.8–3.10) | |
| 1.4 | There is no separate manual-entry screen or route: typed and pasted text imports through the Import sheet's Type mode. The Edit Recipe screen is separate and unaffected | |
| 1.5 | Cook Mode is a full-screen sub-experience with NO tab bar | |
| 1.6 | Prep Mode is a full-screen sub-experience with NO tab bar | |
| 1.7 | Uses React Navigation (not Expo Router) | |
| 1.8 | Post-cook navigation uses `navigation.reset()` with nested state | |
| 1.9 | The root stack is Onboarding | Main. Onboarding is its own stack (Welcome → Amounts → Name, 3.8–3.10) shown before the tabs on first launch, gated by the stored onboarding-complete flag (`useOnboardingComplete`); "Let's cook" resets the root to Main, so Back can't return to it. Both stay registered so Profile's dev-only "Open Onboarding (debug)" row can open Onboarding | |
| 1.10 | Motion #4: the capsule nav's active pill is one shared shape that slides and resizes to the tapped tab with a 220ms spring (damping ratio 0.78, a small overshoot) instead of jumping; its first placement is instant | |
| 1.11 | Motion #5: the nav's "+" rotates 45° into an x (200ms) while the Import sheet is the top screen of the Main stack (whichever entry point opened it), and back when it closes. 1.10 and 1.11 are instant with Reduce Motion (followed live) and never block a tap | |

---

## 2. Design System (🟢 Structural)

### 2.1 Active color tokens — must exist in theme
| Token | Hex | Use |
|-------|-----|-----|
| Cream | `#F7F2EA` | Primary background |
| Oat | `#E9DDCF` | Cards / secondary |
| Clay | `#C98F63` | Decorative on light surfaces — never text/functional icons on Cream. On plain Ink it may carry labels (6.13:1); in Cook Mode also the labels on 8% Cream cards (4.94:1), ingredient amounts on 10% Cream chips (4.65:1), and the running-timer fill under Ink text (6.13:1). Not as text on 12%+ Cream tints (fails AA) |
| Terracotta | `#8A3A1E` | CTAs / logo (AA-compliant). Never text on Ink (2.18:1) |
| Mute | `#5E544B` | Secondary text, icons and section labels on light surfaces (replaces Olive Dark) |
| Ink | `#1F1C19` | Primary text, and the dark surface: capsule nav and Cook Mode's Ink theme (replaces Pine). Post-Cook is always Cream |
| muteOnDark | `#CFC6BA` | Secondary text, labels and idle icons on Ink (replaces Sage `#B7BCAB`) |

Ink replaces Pine, Mute `#5E544B` replaces Olive Dark, and muteOnDark `#CFC6BA` was added (theme swap). No green or olive color is used anywhere in the app UI.

### 2.2 Retired tokens — must be ABSENT (flag as REGRESSED if found)
- 🟢 Plus Jakarta Sans
- 🟢 DM Sans
- 🟢 Old Terracotta `#b34519` (and `#A85D3B`)
- 🟢 Off-white `#fffbf4`
- 🟢 Pine `#364032`, Olive Dark `#4F5840`, Olive `#6F785B`, Sage `#B7BCAB` (retired by the Ink theme swap)

### 2.3 Typography & icons
- 🟢 2.3.1 — Inter is the only font family
- 🟢 2.3.2 — Lucide icons at 1.5px stroke by default; up to 2px is allowed for small glyphs (≤16pt) so they hold their weight. Ink on light surfaces
- 🟢 2.3.3 — Clay is NOT used for any functional icon or text on Cream (2.48:1 fail) — grep for Clay used as text/icon color. Clay text appears only on Ink surfaces (2.1)
- 🟢 2.3.4 — Ingredient references in Cook Mode steps are **two-tone chips inside the sentence**: Ink = 10% Cream fill, Clay amount at 600, Cream name at the step weight (500); Light = Oat fill, Terracotta amount, Ink name. Radius 10, horizontal padding 8, at the step text size (the Aa choice, 3.4.6). No line break inside a chip that fits; a chip wider than the line moves to its own line and shrinks to fit, down to 85% of the step size; past that its text wraps inside the chip at 85% (3.4.1). The fill is 10%, not 12%, because Clay on 12% is 4.34:1
- 🟢 2.3.5 — Cook Mode colors come only from the Ink and Light Cook Mode palettes (`src/theme/cookPalette.ts`, built from the tokens in 2.1), and its fonts only from the `cook*` type roles. No raw color strings in `src/screens/CookMode`

### 2.4 Contrast safety (🟢 Structural where checkable)
- 🟢 2.4.1 — No Terracotta **text** on an Ink surface (2.18:1 fail), and no Terracotta shape on Ink identified only by its edge (on Ink, timer tokens use Clay instead). A Terracotta-filled CTA with a Cream label is allowed on Ink (label 6.97:1): Cook Mode's Next/Finish is one, by design. This reverses the MESA-009 approach for Cook Mode. Post-Cook is always Cream with the Terracotta BottomActionBar (2.5), so no screen in the cooking flow uses `cookPrimary` now. Labels on Ink use Clay or muteOnDark
- 🟢 2.4.2 — `SUPPORT_EMAIL` defined as a single constant in `src/lib/constants.ts`

### 2.5 Shared components (🟢) — `src/components`, reused by later rounds
- 🟢 2.5.1 — **BottomActionBar**: fixed to the bottom, 104 tall including the safe area, Cream, padding 14 / 20 / 38, optional 1px Ink 10% top rule. One full-width button: 52 tall, radius 26, Terracotta, Cream label 17/600 plus Lucide arrow-right 20. Scroll content above it pads by `BOTTOM_ACTION_BAR_HEIGHT`
- 🟢 2.5.2 — **BackButton**: 44 circle, Oat fill (Cream over a photo), Ink chevron-left 22, label "Back"
- 🟢 2.5.3 — **Checkbox** (24 or 28; radius 7 / 8): unchecked 1.5 Ink border on white, checked Ink fill with a Cream check. The check draws in over 150ms as the box fills; **CheckText** turns the row text Mute and draws a strikethrough left to right across its lines over 200ms. The row around it carries the checkbox role and state. Saved checks appear checked on open without animating
- 🟢 2.5.4 — **SegmentedControl**: caps label 11/600 Mute, 6 gap, Oat track (44 tall, radius 22, padding 4, gap 2), segments (36 tall, radius 18, min width 44, padding 14, 15px); active white with Ink 600 and a soft shadow, inactive Mute 500. A radio group. Heights are minimums so large Dynamic Type never clips. The `lg` size (Import's method control) is a full-width 48 track (radius 24) of equal 40-tall segments (radius 20); options may carry an icon 18 (Ink when active, Mute otherwise), and `hideLabel` keeps the group label for VoiceOver only. The `sm` size (Profile's Default units) is a compact track (36 tall, radius 18, padding 3, gap 2) of segments 30 tall, radius 15, padding 0 14, 15px
- 🟢 2.5.5 — Motion in these components and the three flow screens uses react-native-svg and Reanimated only, falls back to an instant change with Reduce Motion (followed live), and never blocks a tap: a tap during an animation completes it
- 🟢 2.5.6 — **BottomSheet**: an Ink 55% scrim over the current screen; the sheet is Cream, top radius 30, padding 12 / 24 / 0, as tall as its content (capped below the status bar; the body scrolls past that) and riding above the keyboard on the keyboard's own timing. Grabber 36×5, radius 3, muteOnDark, centered, with a ~27pt drag band. Header 18 below the grabber: a 32/700 title (−0.045em) on the left and a Close button on the right (44 circle, Oat, Ink Lucide X, label "Close"); with no title, Close alone sits at the top right, 10 below the grabber. A drag down or a scrim tap closes it unless `locked`. Slides in and out over 250ms ease-out, fading instead with Reduce Motion. VoiceOver stays inside it (`accessibilityViewIsModal`), lands on the title (or Close) on open, and the escape gesture closes it. `presentation` 'modal' (default, an RN Modal) or 'inline' (Import, which draws its own scrim); `onBodyMaxHeight` reports the room the content has so it can shrink before it scrolls
- 🟢 2.5.7 — **SettingsRow**: at least 56 tall (it grows at large Dynamic Type), a 1px Ink 14% top rule, and a bottom rule on the last row of a group (`last`). Label 17/500 Ink on the left; on the right a 17 Mute value and/or an 18 Mute Lucide icon (stroke 1.5), gap 8, or a control in their place (`accessory`, e.g. a SegmentedControl `sm`). With `onPress` the whole row is the tap target (a button); disabled rows dim
- 🟢 2.5.8 — **PillButton**: a full-width Terracotta pill, at least 52 tall, radius 26, padding 0 24, Cream label 17/600 plus Lucide arrow-right 20; disabled dims it. Used by the Edit name sheet and Import (it replaced Import's own PrimaryPill with identical styles)
- 🟢 2.5.9 — **NameField**: "FIRST NAME" 11/600 caps Mute, then 8 below a field at least 56 tall, radius 16, white, 1.5 Ink border (15.22:1), padding 0 16, 17 Ink, given-name autofill (`textContentType="givenName"`), words capitalized, max 30 characters (3.6.3), then 12 below a 14 Mute helper. Shared by the Edit name sheet (3.6.6) and Onboarding 3 (3.10)

---

## 3. The 12 Canonical Screens

Each screen: confirm it exists AND its defining elements are present. Structural where the element is static; behavioral where it implies a working data path.

### 3.1 Home (🟢 + 🟡)
Type-only layout on Cream (option P): no photos, chips, filters or category tiles.
- 🟢 Header row (40 tall): "mesa" wordmark (20/700, Ink) on the left; on the right a 40pt Oat search button (Ink Lucide search, label "Search recipes") that opens Recipes with the search field focused. No profile avatar on Home
- 🟢 3.1.1 — Greeting under the header, 15px Mute: "{TimeWord}, {first name}. {ending}" with a name, "{TimeWord}. {ending}" without. TimeWord is Morning before 12:00, Afternoon 12:00–16:59, Evening from 17:00
- 🟡 3.1.2 — The greeting is computed from a time value that refreshes when Home gains focus and once a minute while focused, not on every render (MESA-011)
- 🟢 3.1.3 — Doors: numbered rows ("01", "02", "03"), each a single button with a 1.5px Ink top rule, a 44/700 title, a one-line Mute subline and a 52pt round arrow (primary = Terracotta fill, Cream arrow; secondary = Ink outline). Each door's accessibility label names the action and the recipe (e.g. "Cook again, Pancakes"). At the largest Dynamic Type titles wrap to at most two lines and rows grow instead of clipping
- 🟡 3.1.4 — Home picks one of three states from the data:
  - **Standard** (at least one recipe cooked), greeting ends "Where to?": 01 Cook again ("{last cooked title} · {total time}", primary, opens Recipe Detail); 02 Try new ("{title} · never cooked", secondary, the most recently added never-cooked recipe, hidden when every recipe has been cooked); then Browse all ("{n} recipes", secondary, opens Recipes)
  - **Recipes, nothing cooked yet**, greeting ends "Ready to cook?": 01 Try new (primary), 02 Browse all (secondary), a bottom rule under the last row, and the note "Cook again shows up here after your first cook."
  - **First run** (no recipes), greeting ends "Add your first recipe.", no search button: 01 Paste a link (primary, opens Import on Link with the field focused), 02 Snap a photo (opens Import on Photo), 03 Type it in (opens Import on Type), a bottom rule under the last row, and the note "Cook again and Try new show up here once you have recipes."
- 🟡 Cook again actually reflects real cook history, and the state updates live after a cook or an import
- 🟡 3.1.5 — Motion #3: the first time Home appears after launch, its door rows rise 8 and fade in, 240ms each, 40ms apart (the whole entrance under 400ms); later visits show them at once. Pressing a door nudges its arrow 4 to the right (120ms) and releases it. Instant with Reduce Motion (followed live); never blocks a tap
- ~~Quick-filter chips in the header~~ — **removed for V1** (simplify pass); single filter button planned for V1.1. Their absence is not a regression
- ~~"Your bank" category tiles and their counts~~ — **removed** (Home redesign, option P). Their absence is not a regression
- ~~"Last cooked" card, the Ink header block, the Home search bar and the Home avatar~~ — **removed** (Home redesign, option P). Cook again replaces the last-cooked card. There is no avatar anywhere since Round C (3.6)

### 3.2 Recipes / Library (🟢 + 🟡)
Cream, top padding safe area + 15, side margin 20. A list, not a grid.
- 🟢 3.2.1 — Header row: "Recipes" 44/700 (−0.045em, Ink) on the left; on the right an "Add a recipe" button (44 circle, Oat, Ink Lucide plus, stroke 2.2) that opens the Import sheet on Link
- 🟢 3.2.2 — Count line 6 below, 15 Mute, "{n} recipes" ("1 recipe"). Search field 20 below: 48 tall, radius 24, Oat, padding 18, Mute search icon 18, gap 10, placeholder "Search recipes or ingredients" 16 Mute, typed text Ink. Section label 28 below: "RECENTLY ADDED" 12/600 caps Mute, or "{n} RESULTS" while a search has text. None of these show while the library loads (row skeletons instead)
- 🟢 3.2.3 — Rows 12 below the label: 88 tall with a 1px Ink 14% top rule; a 64×64 radius-16 thumb (the photo, or Oat with an Ink Lucide utensils 28 when there is none or it fails to load), gap 14, title 18/600 (−0.02em) on one line with ellipsis, meta 14 Mute "{total time} · {meal type}" leaving out missing parts. A row opens Recipe Detail. Newest first (createdAt, then insert order). The list scrolls under the floating nav and its last row clears it; an opaque Cream strip covers the status bar
- 🟢 3.2.4 — Empty library: only the header row, then "No recipes yet." 20/600 Ink, "Paste a link, snap a photo, or type one in." 15 Mute, and a Terracotta "Add a recipe" pill (52 tall, radius 26, Cream label and arrow) that opens Import on Link
- 🟢 3.2.5 — No search results: "No recipes match that search." 15 Mute, with an underlined "Show all recipes" that clears the search. There is no swipe-to-delete or long-press menu on rows (deleting is on Recipe Detail)
- 🟡 3.2.6 — Home's search button opens Recipes with the search cleared and focused; Browse all opens it cleared
- ~~Filter and category pill rows (category, shortcut and auto-tag pills)~~ — **removed for V1** (simplify pass); single filter button planned for V1.1. Their absence is not a regression. There is no Home-applied filter either: Home's search button and Browse all door open Recipes with the search cleared
- 🟡 Search returns matches on both tags AND ingredients (report if search is title-only)

### 3.3 Import (🟡 — this is a hot zone for bugs)
A transparent modal (1.3) with its own Ink 55% scrim: the BottomSheet (2.5.6, inline) titled "Add a recipe", a centered Loading card, and an error sheet. `src/screens/Import/`.
- 🟢 3.3.5 — Method control 20 below the header: SegmentedControl `lg` with Link (link), Photo (camera) and Type (pen). Switching keeps the sheet open and keeps what was typed in each mode
- 🟢 3.3.6 — **Link**: "RECIPE LINK" 11/600 caps Mute 24 below the control; a field 8 below (56 tall, radius 16, white, 1.5 Ink border, padding 0 8 0 16, placeholder "Paste a link from any site", URL keyboard); helper 12 below, 14 Mute: "Mesa keeps the ingredients and steps. The ads and life stories stay behind."; a full-width Terracotta "Import recipe" (52, radius 26, arrow) 24 below, disabled while the field is empty. On Import the link is checked in the app first: the leading link is taken from the text (`extractUrl`, which keeps bare domains of any depth, ports, paths and queries) and must pass `isValidRecipeLink` (`src/lib/importErrors.ts`: an optional http(s) scheme, a host of at least two labels ending in a letters-only top-level domain, an optional port, no spaces or credentials). One that fails goes straight to the invalid-link error (3.3.12) with no request sent
- 🟡 3.3.1 — Clipboard detection: when the field is empty and `hasUrlAsync` reports a link on the clipboard (asked again when the app returns to the foreground), the system paste control (UIPasteControl via `ClipboardPasteButton`) shows inside the field on the right as an Oat capsule, 76×40, with an Ink "Paste" label (its font is the system's; only fill, label colour, corners and frame can be set). A tap fills the field without any paste-permission prompt; it hides once the field has text. Nothing reads the clipboard before that tap
- 🟢 3.3.7 — **Photo**: two rows 24 below the control, each 76 tall with Ink 14% rules above and below: a 48 Oat circle with an Ink icon 22, an 18/600 title over a 14 Mute subline, an Ink chevron. "Take a photo / Use your camera" opens the camera; "Choose from library / Pick a photo you already have" opens the picker. Helper 16 below: "Cookbook pages and handwritten cards both work. Mesa reads the photo and writes out the steps with amounts inline." No Import button: a picked photo goes straight to Loading. Permissions, HEIC transcode, size cap and cache cleanup are those of `src/lib/photoImport.ts` (6a.7)
- 🟢 3.3.8 — **Type**: "RECIPE TEXT" 24 below the control; a box 8 below (300 tall, radius 16, white, 1.5 Ink border, padding 14 16, 16 Ink, line-height 1.45, placeholder "Paste or type the ingredients and steps"); helper 12 below: "Any order, any format. Mesa sorts it into ingredients and steps."; "Import recipe" 24 below, disabled while empty. 20,000-character limit; a small Mute "{n} / 20,000" counter appears from 15,000. With the keyboard up or at large Dynamic Type the box shrinks (to 120) before the sheet scrolls
- 🟢 3.3.9 — **Loading** (a centered card, not a sheet): left/right 20, Cream, radius 30, padding 32 24 24, centered contents; not dismissible by drag or scrim tap. A 96×96 radius-28 Oat tile, "IMPORTING" 12/600 caps Terracotta, "Reading the recipe." 32/700 (announced to VoiceOver), the link without "https://" on one line (links only), and an underlined 44-tall "Cancel import" that aborts the request and returns to the sheet in the same mode with the input kept (a recipe saved in the instant before the cancel is deleted again). Android back mid-import cancels too
- 🟢 3.3.10 — Loader: Lucide carrot, cooking-pot, soup and chef-hat in Ink at 56, stroke 1.25, take 2s turns in an 8s loop: each draws in (stroke-dashoffset) over the first 14%, holds to 22% and fades out by 25%; the soup's steam bobs 1.5 every 1.2s. Reduce Motion: a static, fully drawn cooking-pot
- 🟢 3.3.11 — Success (Motion #8): the tile swaps to a Lucide check drawn over 400ms (instant with Reduce Motion), the card and scrim fade, and the stack resets to [Tabs, Recipe Detail] for the new recipe. A link already in the library opens the saved recipe (no second import)
- 🟢 3.3.12 — **Error** (the sheet with no title and no method control): Close 10 below the grabber; "COULDN'T IMPORT" 12/600 caps Terracotta (the same label for every cause); a 32/700 headline (an alert) and a 15 Mute body chosen by cause (`LINK_FAILURE_COPY` and `classifyLinkFailure` in `src/lib/importErrors.ts`, Deno tests beside it):
  - Link, no recipe on the page: "No recipe found." / "That page didn't have a recipe Mesa could read. A photo or the pasted text usually works."
  - Link, the page couldn't be opened (the service's "We couldn't load that page…": fetch failed, blocked, bad status, too large): "Couldn't open that page." / "The site didn't load for Mesa. Check the link, or try a photo or the pasted text."
  - Link not valid (the in-app check, or the service's "That doesn't look like a valid URL." / "Missing or invalid URL."): "That link doesn't look right." / "Check the link and try again."
  - Photo and text failures, rate limits, oversize requests and offline: "No recipe found." with the service's or app's own message as the body
  VoiceOver hears the headline and the body. Then a full-width Terracotta "Try another link" (back to Link with the old link kept) and two equal Oat pills (48, radius 24, gap 10): "Use a photo" (Photo) and "Type it in" (Type)
- 🟢 3.3.13 — Closing (Close, scrim tap, drag, Android back) slides the sheet out and fades the scrim before the screen leaves
- 🟡 3.3.2 — URL import actually parses a real recipe end-to-end (hits the Edge Function / Claude Haiku)
- 🟡 3.3.3 — Import error handling: malformed URL / unparseable page degrades gracefully (no crash, user-facing message)
- 🟡 3.3.4 — When the service answers 400, 413, 429 or 503, the user sees the server's own `error` text (e.g. the rate-limit message). Network failures and unreadable bodies keep the generic wording

### 3.4 Cook Mode (🟡 — Mesa's core wedge, audit carefully)
- Two themes, one layout: Ink (dark) and Light (3.12). Values below are written Ink / Light. Until the user taps the theme toggle, Cook Mode follows the phone's appearance (3.4.6)
- Layout (Dec 9 board): full screen, no nav, side padding 24, top padding safe area + 15, status bar to match the theme. From the top:
  - Top row, 44 tall: "Exit" text button (16/600, muteOnDark / Mute) left. Right group, gap 12, in this order: "Step {n} of {total}" (14/600, muteOnDark / Mute), the Aa button, the theme toggle, whose right edge sits on the 24 margin. There is no Cook settings menu
  - Aa button: 40 circle, Cream 12% fill with "Aa" 15/700 Cream / Oat fill with "Aa" Ink. Label "Text size, {Regular|Large|Extra large}. Double tap to change." (3.4.6)
  - Theme toggle: 40 circle, Cream 12% fill with a Cream Lucide sun 18, label "Switch to light" / Oat fill with an Ink Lucide moon 18, label "Switch to dark"
  - Progress dots 14 below: gap 6, 8 tall, radius 4. Current 24 wide Clay / Terracotta; done 8 wide Cream 55% / Ink 55%; upcoming 8 wide Cream 20% / Ink 18%. Hidden from VoiceOver, and not shown at all when a recipe has more than 20 steps (the counter covers it)
  - Recipe label 36 below: the title in caps, 12/600, tracking 0.16em, Clay / Terracotta
  - Step text 14 below: 500 weight, line-height 1.5, tracking −0.01em, Cream / Ink, at the Aa size (24, 28 or 32). Dynamic Type scales it up from that size (capped at 1.4×) and never below it. Long steps scroll, with a bottom fade that ends above the Next card
  - "You'll need" card under the step text (unnamed ingredients only): same style as the Next card
  - Next card pinned 36 above the controls, left and right 24, padding 18/20, radius 22, Cream 8% / white fill: "NEXT" 11/600 caps Clay / Terracotta, then 8 below it the next step's text, 16, line-height 1.4, muteOnDark / Mute, max 3 lines. Hidden on the last step
  - Controls, gap 12, bottom offset the larger of (bottom safe-area inset + 4) and 16: Previous (56 circle, 1.5 border Cream 40% / Ink, Cream / Ink chevron-left, "Previous step", disabled and dimmed on step 1) and Next (fills the row, 56 tall, radius 28, Terracotta, Cream "Next" 17/600 + arrow 20 in both themes; "Finish" on the last step, which goes to Post-Cook)
- 🟡 3.4.1 — Inline ingredients render INSIDE the step sentence as two-tone chips (2.3.4) (the defining feature). Metric conversion and serving scale apply to chips as before. A chip followed by punctuation leaves room for it, so the pair never runs past the text column
- 🟡 3.4.2 — Timer tokens (the time phrase in a step; detection unchanged) have the chip's shape (radius 10, padding 8, step size), a Lucide timer icon 20 (stroke 1.8) before the text, gap 4, a 1.5 border in every state so the size never changes, and a 44 minimum hit area:
  - Idle: no fill, border Cream 40% / Ink, text and icon Cream / Ink, showing the step's own phrase (it wraps inside the token rather than being cut off). Label "Timer: {phrase}. Double tap to start."
  - Running: a countdown "m:ss" in tabular numbers in place of the phrase. Clay fill with Ink text and icon / Terracotta fill with Cream text and icon. Tapping cancels it back to Idle. Label "Timer running, {m:ss} left. Double tap to cancel."
  - Finished: a Lucide bell replaces the timer icon and the text reads "Time's up". Clay 18% fill, 1.5 Clay border, Clay bell, Cream text / Terracotta 12% fill, Terracotta border and bell, Ink text. The completion haptic fires; tapping returns it to Idle. Label "Timer done. Double tap to dismiss."
- 🟡 3.4.3 — Tapping a timer token starts a named countdown
- 🟡 3.4.4 — Swipe left/right navigates steps (a 3-pane carousel), and the **Previous / Next buttons** sit at the bottom; there are no edge taps. Next becomes Finish on the last step. Medium haptic on Next, Light on Previous. A tap during a slide completes it, and the tap then acts from the new step (double-tap Next goes two steps on; Next then Previous returns). Finishing is always deliberate: over-swiping the last step does nothing, and a tap that went down on "Next" never finishes, even if the slide it completed made the button read Finish
- 🟡 3.4.5 — Screen wake lock is active while Cook Mode is open
- 🟡 3.4.6 — Theme and text size:
  - Theme: if the user has never chosen one (`cook_mode_theme` null in `user_preferences`), Cook Mode follows the phone's appearance live (dark = Ink, light = Light). Once they tap the toggle, their choice is saved and used for every later cook
  - Text size: each tap on Aa cycles the step size 24 → 28 → 32 → 24, saved in local storage (`mesa.cookmode.textSize`) and used for every later cook. The old M/L/XL values migrate to 24/28/32 on first read and are rewritten. The first paint waits for both values, so neither jumps
  - Post-Cook is Cream whichever theme Cook Mode used
- 🟢 3.4.7 — The step position is shown as "Step {n} of {total}" in the top row plus the progress dots (the large 40–56pt step number was retired by the CookMode board)
- 🟡 3.4.8 — Contrast: all text at least 4.5:1 in both themes and every timer state; token borders, the current dot and the Previous border at least 3:1. At the largest Dynamic Type with 32 selected, step text scrolls rather than clipping and the controls stay reachable, including on an iPhone SE
- 🟡 3.4.9 — Motion (Reanimated and react-native-svg only). With Reduce Motion on, each falls back to an instant change, and the setting is followed live while Cook Mode is open:
  - Dots: on a step change the new current dot stretches 8 → 24 and the previous one shrinks, 200ms ease-out, starting with the slide
  - Theme toggle: the old background fades out over the new one in 250ms, and the new sun or moon icon turns in
  - Finished timer: a ring pulses out from the token's edge (spread 0 → 6, fading) every 1.6s until tapped; only on the current step
  - Nothing blocks input: a touch completes any motion in progress
- 🟡 3.4.10 — Timers always play their sound; any stored timer-sound setting is ignored (there is no setting). The in-app chime follows the ring/silent switch and plays over the user's music or podcast without stopping it (`playsInSilentMode: false`, `interruptionMode: 'mixWithOthers'`, iOS's ambient category; iOS can't duck other audio in this mode). In the background the notification's sound (`timer-complete.wav`) follows the switch too. The completion haptic fires either way
- Note: timer tokens and chips use the flex-wrap segment approach, not inline View-in-Text

### 3.5 Prep Mode (🟡)
- Cream, side padding 20, top padding safe area + 15, no nav. BackButton (2.5.2) returns to Recipe Detail. Everything below the Back row scrolls, and the last row clears the action bar
- Label 26 below the top row: the recipe title in caps, 12/600, Terracotta. Headline 10 below: "Prep first." 44/700, −0.045em, line-height 1, Ink
- Status line 10 below, 15 Mute: "Do these before the heat goes on. {done} of {total} done.", crossfading to "All set. Time to cook." when every task is done
- Progress bar 14 below: 6 tall, radius 3, Oat track, Ink fill at done/total that slides to its new width over 250ms. Exposed as a progress bar
- 🟡 3.5.1 — Tasks 22 below: rows at least 72 tall, padding 14 0, 1px Ink 14% top rule, gap 14: Checkbox 28, task text 17/500 (line-height 1.35, wrapping), and a wait badge on the right when the task has one (Oat, 28 tall, padding 0 10, radius 14, Ink 13/600, "{n} min"; a wait not in minutes shows as written). Tapping anywhere on a row toggles it with a **Light impact** haptic
- 🟡 3.5.2 — The matching ingredient's amount sits inside the task text in 700 ("Grate **2 cloves** garlic"), scaled and converted like the rest of the flow; temperatures are converted
- 🟡 3.5.3 — The list is the stored tasks plus any the ingredient names imply. Prep checks are saved per recipe (3.7.4). No tools or affiliate section, even with `AFFILIATES_ENABLED` on
- 🟡 3.5.4 — BottomActionBar "Start cooking" opens Cook Mode with the same scale, whether or not every task is checked

### 3.6 Profile (🟢)
Cream, top padding safe area + 15, side margin 20, the nav with Profile active. Content scrolls under the floating nav and its last line clears it; an opaque Cream strip covers the status bar. No account, sign-in, subscription or affiliate wording.
- 🟢 3.6.1 — Header "Profile" 44/700 (−0.045em, Ink). Stats 24 below: a 1.5 Ink top rule, 18 padding above, two equal columns, gap 16, each a number 44/700 Ink and 6 below a caps label 12/600 Mute: "{n} RECIPES" (every saved recipe) and "{n} COOKED" (distinct recipes cooked at least once, not total cooks). Each reads as one VoiceOver element. No avatar, name header, tagline or "This week" stat
- 🟢 3.6.2 — Section labels 12/600 caps Mute (0.16em): "YOU" 24 below the stats; "COOKING", "YOUR DATA" and "ABOUT" each 22 below the group above. Rows (SettingsRow, 2.5.7) start 8 below their label
- 🟢 3.6.3 — Name rules: first name, trimmed, max 30 characters, stored in `user_preferences.display_name` (nullable) via `getDisplayName` / `setDisplayName`; Onboarding 3 saves it through `finishOnboarding`
- 🟢 3.6.4 — Groups, in order:
  - YOU: "Name", showing the saved first name in Mute plus a chevron-right, or "Add" in Mute with no name. It opens the Edit name sheet (3.6.6)
  - COOKING: "Default units" with a SegmentedControl `sm` (2.5.4) on the right: US / Metric, the existing `measurement_system` preference (default US). The only place it is saved (3.7.1)
  - YOUR DATA: the caption 8 below the label, 14 Mute, line-height 1.45: "Your recipes are stored on this iPhone. Deleting the app deletes them." Then 10 below "Export recipes" with a share icon (3.6.5)
  - ABOUT: "Privacy policy" with an external-link icon, opening `PRIVACY_POLICY_URL` (the site's /privacy page); "Contact support" with a mail icon, opening a mail draft to `SUPPORT_EMAIL` (support@cookwithmesa.com)
  - Version 14 below the last group, 13 Mute: "Mesa {version} ({build})" from the installed app (expo-application `nativeApplicationVersion` / `nativeBuildVersion`, so a TestFlight build shows its EAS build number). app.json (`expoConfig.version` / `ios.buildNumber`) only fills a missing value in development (`formatVersionLine` in `src/lib/appVersion.ts`, Deno tests beside it)
  - Development builds only (`__DEV__`): "Open Onboarding (debug)" and "Component Showcase (debug)" below the version (MESA-002)
- 🟡 3.6.5 — "Export recipes" writes one Markdown file, `mesa-recipes-YYYY-MM-DD.md`, to the cache directory and opens the iOS share sheet with it (React Native `Share`, `url` option; no new native dependencies). Per recipe: title, source URL, time, servings, category, ingredients, numbered steps as plain text with ingredient and timer chips spelled out, and the notes from the last cook. The row is disabled, with the note "Import a recipe to export a backup.", when there are no recipes
- 🟡 3.6.6 — **Edit name** (BottomSheet, 2.5.6, title "Your name"): NameField (2.5.9) 24 below the header, prefilled with the saved name, helper "Used for the greeting on Home. Leave it empty to skip it."; a PillButton "Save" (2.5.8) 24 below. Save stores the trimmed name (empty clears it), closes the sheet, and the Name row and Home's greeting update
- ~~Cooking frequency, Dietary preferences, Skill level, Default serving size, Timer sound and "Show rating prompt after cooking" rows, the ACCOUNT section and the preference edit screens~~ — **removed** in Round C. The stored values stay in `user_preferences` and are read where code still needs a default, but nothing edits them; the timer sound and rating prompt values are ignored (3.4.10, 3.11). Their absence is not a regression

### 3.7 Recipe Detail (🟢 + 🟡)
- Photo full-bleed from the top, 320 tall, cover. With no photo: Oat with a Lucide utensils icon 56 in Ink; tapping it opens the add-photo sheet. A compact Cream title bar appears once the photo has scrolled under the buttons
- Over the photo at safe area + 11, 20 from each edge: Back and More, 44 Cream circles with Ink icons. More opens the overflow menu: Edit Recipe, View Original (imported recipes only), Add / Change Category, Change Photo, Delete Recipe
- Sheet starting 30 above the photo's bottom edge: Cream, top radius 30, padding 28 24 0, scrolling with the content:
  - Meal type in caps (12/600, 0.16em, Terracotta), hidden when there is none or it is "Other"; title 8 below (36/700, −0.045em, line-height 1.02, two lines max)
  - Meta row 16 below, gap 18: Ink Lucide icon 18 + 15/500 Ink text for clock "{total time}", users "{n} servings" (the recipe's yield) and list "{n} ingredients"; each hidden without data
  - Tags (auto-generated) as Oat pills below the ingredient list; Tools behind `AFFILIATES_ENABLED`
- 🟡 3.7.1 — Controls 22 below the meta row, side by side (gap 16, wrapping): SERVINGS and UNITS segmented controls (2.5.4). Servings offers 0.5x, 1x and 1.5x the yield, labeled with the serving counts (pretty fractions), or "½x", "1x", "1.5x" with no yield; 1x by default. It replaces the stepper and the ½x / ¼x presets, stays session-only and carries into Prep and Cook Mode. Units is US / Metric: it starts on Profile's Default units (3.6.4), and a change here lasts for this visit only (it is not saved) and carries into Prep and Cook Mode (the `units` route param). Cook Mode reads Default units only when it has no param
- 🟡 3.7.2 — "Ingredients" (20/700, −0.03em) with "{checked} of {total}" (14 Mute) on the right, wrapping under it at large Dynamic Type. Every ingredient is listed: rows at least 48 tall, 1px Ink 12% top rule, Checkbox 24, then the scaled and converted amount in 700 and the name (and prep) in 400. The whole row toggles the check
- 🟡 3.7.3 — BottomActionBar with its top rule: "Start cooking" opens Prep Mode when the recipe has prep tasks (the same list Prep Mode shows), otherwise Cook Mode
- 🟡 3.7.4 — Ingredient and prep checks are saved per recipe in local storage (`mesa.checks.{ingredients|prep}.{recipeId}`) and survive leaving the screen and relaunching. They clear when the cook is finished (Finish, which always opens Post-Cook) and when the recipe is deleted; not on Exit from Cook Mode

### 3.8 Onboarding — Welcome (🟢)
Every onboarding screen (`OnboardingFrame`): Cream, no nav, top padding safe area + 15, side margin 20, everything above the action bar scrolls (largest Dynamic Type, iPhone SE). A 44-tall top row: the "mesa" wordmark (20/700, −0.03em, Ink) on screen 1, the BackButton (2.5.2) on screens 2 and 3; on the right a counter 12/600 caps Mute (0.16em) "01 / 03", "02 / 03", "03 / 03" that VoiceOver reads as "Step {n} of 3". Each ends with a BottomActionBar (2.5.1). Motion #9: each headline rises 12 and fades in over 300ms when its screen mounts (instant with Reduce Motion). No preference questions, before/after "AD" mock, sample recipe or progress dots.
- 🟢 3.8.1 — Headline 72 below the top row: "Just the" / "recipe." on two lines, 72/700, −0.05em, line-height 0.98, shrinking to fit rather than breaking a word (Dynamic Type capped at 1.5×)
- 🟢 3.8.2 — Body 18 below, 17 Mute, line-height 1.45: "Mesa turns any recipe into clean steps, with the amounts right where you need them."
- 🟢 3.8.3 — Rows 36 below: "No ads", "No life stories", "No account needed", each at least 64 tall with a 1.5 Ink top rule (the last also a bottom rule), 24/700, −0.035em, Ink
- 🟢 3.8.4 — Button "Get started" opens screen 2

### 3.9 Onboarding — Amounts in the steps (🟢)
- 🟢 3.9.1 — Headline 28 below the top row: "Amounts live in the steps." 44/700, −0.045em, line-height 1. Body 14 below, 17 Mute: "No more scrolling back up mid-cook to check how much."
- 🟢 3.9.2 — Before card 28 below: white, radius 22, padding 18 20. "A RECIPE SITE" 11/600 caps Mute; 8 below "Add the garlic and cook until fragrant." 18/500 Ink, line-height 1.4; 10 below a chevron-up 14 and "How much garlic? Scroll up to find out." 13 Mute, gap 6
- 🟢 3.9.3 — Mesa card 12 below: Ink, radius 22, padding 18 20. "MESA" 11/600 caps Clay (6.13:1); 8 below "Add {3 cloves garlic} and cook until fragrant." 22/600 Cream, line-height 1.4. The chip: Cream 10% fill, radius 8, padding 0 6, no line break inside, "3 cloves" in Clay 700 and "garlic" in Cream. The card's text grows with Dynamic Type up to 1.6×, and the chip shrinks to fit the card rather than wrap or cut off. Each card reads as one VoiceOver element
- 🟢 3.9.4 — Static. Button "Next" opens screen 3

### 3.10 Onboarding — First name (🟢 + 🟡)
- 🟢 3.10.1 — Headline 28 below the top row: "What should we call you?" 44/700. NameField (2.5.9) 32 below, empty, with the helper "Optional. It's just for the greeting on Home, and you can change it in Profile."
- 🟡 3.10.2 — Button "Let's cook", always enabled: it saves the trimmed name if one was typed (a blank field saves none and Home greets without a name), marks onboarding complete, and resets to Main, landing on Home in its first-run state (3.1.4). The action bar rides just above the keyboard. A relaunch doesn't show onboarding again
- No paywall, no forced account

### 3.11 Post-Cook (🟢 + 🟡)
- Post-Cook always opens after Finish; any stored rating-prompt setting is ignored and there is no path that skips it.
- Full screen, always Cream (whichever theme Cook Mode used), no nav, no close button. There is no way back into Cook Mode: swipe-back is off and back actions are blocked. BottomActionBar "Done" saves pending notes and resets to Home at the tab root; the cook is marked complete when Post-Cook closes
- One centered column above the action bar, left and right 20, all text centered; it scrolls on short phones instead of shrinking the type: a 112 Oat tile with a Lucide chef-hat 60 (Ink, stroke 1.25); "COOKED TONIGHT" 28 below (12/600 caps, Terracotta); "Nice work." 10 below (64/700, −0.05em, one line, shrinking to fit only on a narrow screen); the recipe name 10 below (17 Mute); a 32×1.5 Ink divider 32 below; "How did it turn out?" 28 below (15 Mute)
- 🟡 3.11.3 — Stars 6 below: five 48×48 targets (icon 36, stroke 1.5), gap 2; filled Terracotta fill and stroke, empty Mute outline. A tap sets the rating with a selection haptic, and tapping the current top star clears it. Labels "Rate {n} stars". The tapped star pops 1 → 1.08 → 1 over 180ms and newly filled stars fill left to right, 30ms apart. Only a user's tap animates: a re-cook's prefilled rating shows filled at once, with no ripple
- 🟡 3.11.4 — Notes 16 below: full column width, 100 tall, radius 16, Oat, no border, padding 14 16, 16 Ink, line-height 1.4, left-aligned, placeholder "Notes for next time" in Mute. Rating saves on tap and notes shortly after typing stops (and on Done). A re-cook starts from the last cook's rating and notes; nothing is written until the user changes something
- 🟡 3.11.5 — Celebration, once on open (~2.2s): the chef-hat draws itself over ~1.1s; the tile pops 1 → 1.06 → 1 from ~0.85s to 1.7s; a burst of 12 Terracotta lines (stroke 2.5, round caps, 30° apart, alternating radius 70–88 and 72–82) fades in scaling 0.82 → 1 (0.95–1.3s) and out scaling to 1.14 (1.3–2.2s); a success haptic when the burst starts. With Reduce Motion the hat is shown drawn, with no pop or burst. A tap completes it
- ~~🟡 3.11.1 — Affiliate cards ("Used in this recipe"), max 2, with "via Amazon" attribution~~ — **Off for V1** behind `AFFILIATES_ENABLED` (§4), to be revisited after Amazon mobile app approval. With the flag off Post-Cook ends after the notes field
- ~~🟢 3.11.2 — Disclosure line below the cards, with the wording in 4.6 (shown only when cards are)~~ — **Off for V1** behind `AFFILIATES_ENABLED` (§4), to be revisited after Amazon mobile app approval

### 3.12 Cook Mode — Light (🟢)
- Same layout as 3.4, with the Light values: Cream background; step text Ink; Exit and counter Mute; Aa and toggle Oat with Ink glyphs (moon); recipe label, card labels, chip amounts and current dot Terracotta; done dots Ink 55%, upcoming Ink 18%; chips Oat fill with Ink names; Next and You'll need cards white with Mute text (7.38:1) and Terracotta labels (7.76:1); Previous border and chevron Ink; Next stays Terracotta. Timer tokens per 3.4.2
- Light passes contrast (3.4.8); reachable with the theme toggle or by following a light system appearance (3.4.6)

---

## 4. Affiliate Implementation (🟢 + 🟡)

> **Off for V1.** Every criterion in this section (Recipe Detail Tools, Post-Cook, the 2-card cap and the disclosure) is behind `AFFILIATES_ENABLED` in `src/lib/constants.ts`, which is `false` for launch, to be revisited after Amazon mobile app approval. 4.1–4.6 describe behavior with the flag **on** and are not audited while it is off; their absence is not a regression. Tool extraction, stored tools and prices, the click table and the Edge Function are unchanged, so turning the flag on restores this behavior.

- 🟢 4.0 — With `AFFILIATES_ENABLED = false`, no affiliate card, "via Amazon" link or disclosure renders anywhere: Recipe Detail and Post-Cook hide their tools sections whole (no empty header, spacer or divider), and `AffiliateCard` / `AffiliateDisclosure` render nothing wherever they are used
- 🟢 4.1 — Amazon tag `cookwithmesa-20` present in affiliate link construction
- 🟢 4.2 — Affiliate cards appear ONLY on Recipe Detail ("Tools" section) and Post-Cook — never in Prep Mode (removed in Round A), the tab bar or an interstitial
- 🟢 4.3 — Max 2 cards per surface (Recipe Detail, Post-Cook)
- 🟢 4.4 — Card pattern: category icon + product name + "via Amazon"; **NO price** (Amazon Associates doesn't allow a hardcoded or estimated price), NO star ratings. The stored `price` is kept but never rendered
- 🟡 4.5 — Tap opens the partner link in a system web view / share sheet, not an invisible in-app webview
- 🟢 4.6 — Recipe Detail and Post-Cook each show, whenever affiliate cards are shown, exactly: "Mesa earns a commission on qualifying purchases. As an Amazon Associate, Mesa earns from qualifying purchases." Caption style, centered, Mute (both surfaces are Cream). One shared component and constant (`AffiliateDisclosure`, `AFFILIATE_DISCLOSURE`)

---

## 5. Known Gaps From the Validation Report

These were flagged "Missing" in the April report. The audit must explicitly confirm whether each was built. (Duplicates of §3 criteria, consolidated here so none slip.)

- 🟡 5.1 — Screen wake lock (Cook Mode) — was MISSING
- 🟡 5.2 — Inline per-step timers — was MISSING
- 🟡 5.3 — iOS Share Extension (`expo-share-extension`) — was MISSING. Confirm "Share to Mesa" works from Safari/Pinterest/etc.
- 🟡 5.4 — Clipboard auto-detect on Import — was MISSING
- 🟡 5.5 — Haptic feedback on Prep checks + Cook step advance — was MISSING
- 🟡 5.6 — Swipe-to-advance in Cook Mode — was MISSING
- 🟡 5.7 — Light/dark in Cook Mode — was MISSING. Now follows the system appearance until the user taps the theme toggle; that choice is remembered (3.4.6)
- 🟢 5.8 — Dynamic Type support + Cook Mode text size (the Aa button: 24 / 28 / 32, migrated from M/L/XL)

---

## 6. Backend / Infra (🟢)

- 🟢 6.1 — Supabase project Active (note: free tier auto-pauses ~7 days idle; known dev-friction issue)
- 🟢 6.2 — `verify_jwt` status — **enabled** (`verify_jwt = true` in `supabase/config.toml`, closed as MESA-012). Imports therefore require the client to ship the **legacy JWT anon key** (`eyJ...`) in `EXPO_PUBLIC_SUPABASE_ANON_KEY`; a publishable key (`sb_publishable_*`) is rejected by the gateway as `UNAUTHORIZED_INVALID_JWT_FORMAT` and breaks import with no app-side code change.
- 🟢 6.3 — Recipe parsing/enrichment runs via Supabase Edge Functions (Claude Haiku)
- 🟢 6.4 — EAS build config: `autoIncrement` on, auto-submit to TestFlight
- 🟢 6.5 — The import function's secrets are `ANTHROPIC_API_KEY` and `IP_HASH_SECRET` (plus Supabase's built-ins). No Storage bucket is used (see 6a.4–6a.5)

---

## 6a. Privacy (🟢 + 🟡)

- 🟢 6a.1 — No user content (recipe titles, notes, ingredients, names, SQL) in any Sentry event or breadcrumb. Enforced in `src/lib/sentryScrub.ts` (Deno tests beside it), wired in `src/monitoring/sentry.ts`: console breadcrumbs dropped; touch/UI keep component names only; navigation keeps route names only; HTTP keeps method, host and status only; exception text with SQL or drizzle parameters becomes the error class name; `request`, `user`, `extra` and the device name dropped.
- 🟢 6a.2 — `sendDefaultPii`, `attachScreenshot`, `attachViewHierarchy` false; no Session Replay; native iOS auto and network breadcrumbs off. Flag any change to these as REGRESSED.
- 🟡 6a.3 — Confirm on a release build by reading a raw Sentry event after touching a recipe door and forcing a drizzle error.
- 🟢 6a.4 — **The server keeps only rate-limit rows, for 2 days.** `public.import_usage` holds `(device_id, ip_hash, created_at)`: the app's random install UUID, `HMAC-SHA256(ip, IP_HASH_SECRET)` and the time. Mesa's code stores no raw IP (the `ip` column was dropped in `20261209120000_import_usage_privacy.sql`); Supabase's own gateway logs are outside its control (🟡 6a.10). The import function deletes rows older than 2 days after every insert (`usage.ts` `pruneOldUsage`, indexed on `created_at`, never fails an import; no pg_cron). Without `IP_HASH_SECRET` the per-IP limit is skipped with one warning; it never falls back to the raw IP. Service role only: RLS on, no policies, client roles revoked.
- 🟢 6a.5 — **No recipe images, links, photos or text are stored on the server.** The function makes no Storage writes. A link import's picture is downloaded (JPEG/PNG/WebP, ≤ 5 MB, MesaBot user agent) and returned in the response as `imageBase64` + `imageMediaType` with `imageUrl: null`; import photos and typed text are used for the parse only. The app keeps every picture on the phone in `Documents/recipe-photos/`, stored by file name (6a.11).
- 🟢 6a.6 — **Function logs hold no user content or identifiers.** Every log line goes through `supabase/functions/import-recipe/log.ts`: URLs become their host, IPs `[ip]`, UUIDs `[id]`, quoted text `[quoted]`, anything over 120 chars `[N chars]`. Logged: mode, path, counts, tokens, cost, HTTP status, host, error class. Never logged: request bodies, typed text, image bytes, full URLs, device ids, IPs, the model's reply (its length only). Deno tests beside it.
- 🟢 6a.7 — **Every picture is re-encoded on the phone before it is sent or saved**, through `expo-image-manipulator` (longest side ≤ 1600, JPEG 0.8), so no EXIF or GPS data survives: import photos (`captureRecipePhoto`), photos added to a recipe (`captureRecipePhotoFile`), link-import pictures (`saveRecipeImageFromBase64`) and pictures moved from the old bucket (`saveRecipeImageFromUrl`). The picker's full-size copy and the shrunken import JPEG are deleted from the cache once the base64 is read, so nothing is left after an import succeeds, fails or is cancelled.
- 🟢 6a.8 — **Old bucket pictures move to the phone once.** Shortly after launch, `src/data/imageMove.ts` downloads each `recipes.image_url` that points at the `recipe-images` bucket, re-encodes and saves it, and points the row at the local file. A failed download is retried next launch; Storage's not-found answer (404, or 400 with a not_found body) falls back to the placeholder. A flag stops the lookup once nothing is left; an import from a server that still returns a bucket URL clears it. Deleting a recipe deletes its local picture whatever its source.
- 🟢 6a.9 — **Sentry performance tracing is off**: `tracesSampleRate: 0`, auto-performance, app-start, frame and stall tracking off, the tracing/profiling integrations filtered out by name, and the root profiler disabled. Error and crash reporting are unchanged.
- 🟡 6a.10 — After deploy (`docs/DEPLOY_PRIVACY.md`): `import_usage` has no `ip` column and no row older than 2 days; a link import on the new build shows its picture with the phone offline; a recipe imported before the change still shows its picture (its row now reads `recipe-photos/…`, 6a.11); the function logs for a failed import show a host, not a URL; Logs Explorer's `function_edge_logs` checked for client-IP headers (gateway-side, not Mesa's code); the `recipe-images` bucket is deleted.
- 🟢 6a.11 — **Local photo paths are stored as file names**, e.g. `recipe-photos/{file}.jpg`, never absolute `file://` paths, so they survive the app container moving (updates, backup restores). They resolve against the documents directory at runtime. Every read and write of `recipes.image_url` goes through `src/data/recipeImage.ts` (`imageForStorage` / `imageForDisplay`), built on the pure `src/lib/photoPath.ts` (Deno tests beside it in `src/lib/__tests__/photoPath.test.ts`). A one-time launch migration (`migrateLegacyPhotoPaths`, flag `mesa.photoPaths.v1`) rewrites legacy absolute paths to file names; http(s) URLs are left alone, and the bucket move (6a.8) writes file names too
- 🟢 6a.12 — **Privacy manifest** (`expo.ios.privacyManifests` in `app.json`): `NSPrivacyTracking` false with no tracking domains, and `NSPrivacyCollectedDataTypes` exactly Crash Data, Device ID, Photos or Videos and Other User Content, each not linked to the user, not used for tracking, purpose App Functionality. No Performance Data. The four required-reason API entries (UserDefaults, FileTimestamp, DiskSpace, SystemBootTime) are unchanged. The share extension's own manifest (`plugins/withShareExtensionPrivacyManifest.js`) declares no collected data. 🟡 After `npx expo prebuild --platform ios --no-install` in a scratch copy, `PrivacyInfo.xcprivacy` shows exactly these

---

## 7. Launch-Blocking Checklist (the "can we expand beta" gate)

- 🟡 7.1 — JWT reverted to legacy keys and validated clean (gates external TestFlight)
- 🟡 7.2 — No crash in the core flow: Import → Recipe Detail → Prep → Cook → Post-Cook
- 🟢 7.3 — Footer privacy policy link present (App Store submission requirement)

---

*Confidence reminder: 🟡 items cannot be closed by code-reading alone. An audit reporting 🟡 as PASS means "the code appears to implement this" — final closure requires running the flow on-device.*