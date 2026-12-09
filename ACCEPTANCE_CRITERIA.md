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
- 🟢 Affiliate-only monetization (Amazon, tag `cookwithmesa-20`), surfaced ONLY in Recipe Detail (Tools), Prep Mode and Post-Cook. **Off for V1** behind `AFFILIATES_ENABLED` (§4), to be revisited after Amazon mobile app approval: V1 launches with no affiliate surface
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
| 1.3 | Import has two entry points, both opening the Import modal: the capsule nav's trailing "+" segment (44×44 Oat circle, Ink "+", after a divider; accessibility label "Add a recipe"; visible on Home, Recipes, and Profile) and the "Add a recipe" card at the top of Recipes | |
| 1.4 | The "Add a recipe" card sits under the "My Recipes" title, above search, on Recipes only (never Home). It is hidden only for an empty library, where the empty state carries the import CTA | |
| 1.5 | Cook Mode is a full-screen sub-experience with NO tab bar | |
| 1.6 | Prep Mode is a full-screen sub-experience with NO tab bar | |
| 1.7 | Uses React Navigation (not Expo Router) | |
| 1.8 | Post-cook navigation uses `navigation.reset()` with nested state | |

---

## 2. Design System (🟢 Structural)

### 2.1 Active color tokens — must exist in theme
| Token | Hex | Use |
|-------|-----|-----|
| Cream | `#F7F2EA` | Primary background |
| Oat | `#E9DDCF` | Cards / secondary |
| Clay | `#C98F63` | Decorative on light surfaces — never text/functional icons on Cream. On plain Ink it may carry labels (6.13:1); in Cook Mode also the labels on 8% Cream cards (4.94:1) and ingredient amounts on 10% Cream chips (4.65:1). Not on 12%+ Cream tints (fails AA) |
| Terracotta | `#8A3A1E` | CTAs / logo (AA-compliant). Never text on Ink (2.18:1) |
| Mute | `#5E544B` | Secondary text, icons and section labels on light surfaces (replaces Olive Dark) |
| Ink | `#1F1C19` | Primary text, and the dark surface: capsule nav, Cook Mode and Post-Cook dark (replaces Pine) |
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
- 🟢 2.3.4 — Ingredient references in Cook Mode steps are **two-tone chips inside the sentence**: dark = 10% Cream fill, Clay amount at 700, Cream name at 600; light = Oat fill, Terracotta amount, Ink name. Radius 10, horizontal padding 8. Chips stay at 28pt (they do not follow M/L/XL), never break across lines, and shrink to fit when wider than a line (3.4.1). The board's 12% fill is 10% because Clay on 12% is 4.34:1

### 2.4 Contrast safety (🟢 Structural where checkable)
- 🟢 2.4.1 — No Terracotta **text** on an Ink surface (2.18:1 fail), and no Terracotta shape on Ink identified only by its edge (an unoutlined timer pill). A Terracotta-filled CTA with a Cream label is allowed on Ink (label 6.97:1): Cook Mode's Next/Finish is one, by design. This reverses the MESA-009 approach for Cook Mode only; Post-Cook still uses the Cream `cookPrimary` button, so the two CTAs now differ. Labels on Ink use Clay or muteOnDark
- 🟢 2.4.2 — `SUPPORT_EMAIL` defined as a single constant in `src/lib/constants.ts`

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
  - **First run** (no recipes), greeting ends "Add your first recipe.", no search button: 01 Paste a link (primary, opens Import with the link field focused), 02 Snap a photo (opens Import and the camera), 03 Type it in (opens manual entry), a bottom rule under the last row, and the note "Cook again and Try new show up here once you have recipes."
- 🟡 Cook again actually reflects real cook history, and the state updates live after a cook or an import
- ~~Quick-filter chips in the header~~ — **removed for V1** (simplify pass); single filter button planned for V1.1. Their absence is not a regression
- ~~"Your bank" category tiles and their counts~~ — **removed** (Home redesign, option P). Their absence is not a regression
- ~~"Last cooked" card, the Ink header block, the Home search bar and the Home avatar~~ — **removed** (Home redesign, option P). Cook again replaces the last-cooked card; the avatar lives on Profile only (3.6.1)

### 3.2 Recipes / Library (🟢 + 🟡)
- Search field
- Recipe cards in a grid
- ~~Filter and category pill rows (category, shortcut and auto-tag pills)~~ — **removed for V1** (simplify pass); single filter button planned for V1.1. Their absence is not a regression. There is no Home-applied filter either: Home's search button and Browse all door open Recipes with the search cleared
- 🟡 Search returns matches on both tags AND ingredients (report if search is title-only)

### 3.3 Import (🟡 — this is a hot zone for bugs)
- URL paste field
- Photo and Manual options present
- 🟡 3.3.1 — Clipboard auto-detect banner ("Link detected — import this?") appears when a recipe URL is on the clipboard
- 🟡 3.3.2 — URL import actually parses a real recipe end-to-end (hits the Edge Function / Claude Haiku)
- 🟡 3.3.3 — Import error handling: malformed URL / unparseable page degrades gracefully (no crash, user-facing message)
- 🟡 3.3.4 — When the service answers 400, 413, 429 or 503, the user sees the server's own `error` text (e.g. the rate-limit message). Network failures and unreadable bodies keep the generic wording

### 3.4 Cook Mode (🟡 — Mesa's core wedge, audit carefully)
- Ink dark surface by default: Cook Mode **always opens in Ink dark**, whatever the system appearance
- Layout (board CookMode, Ink): full screen, no nav, side padding 24, top padding safe area + 15 (as Home), status bar light. From the top:
  - Top row, 44 tall: "Exit" text button (16/600, muteOnDark) left; "Step {n} of {total}" (14/600, muteOnDark) right, just left of a 44×44 Cook settings button (Lucide sliders-horizontal, 22, stroke 1.5, muteOnDark, label "Cook settings")
  - Progress dots 14 below: gap 6, 8 tall, radius 4. Done 8 wide Cream 55%, current 24 wide Clay, upcoming 8 wide Cream 20%. Hidden from VoiceOver
  - Recipe title label 36 below: caps 12/600, tracking 0.16em, Clay
  - Step text 14 below: 28/600, line-height 1.34, tracking −0.02em, Cream. Scrolls, with a bottom fade that ends above the Next card
  - "You'll need" card under the step text (unnamed ingredients only): Cream 8% fill, radius 22, padding 18/20, "YOU'LL NEED" 11/600 caps Clay, items 16 muteOnDark
  - Next card pinned 36 above the controls, same style: "NEXT" label, then the next step's text 16 muteOnDark, line-height 1.4, max 3 lines. Hidden on the last step
  - Controls 4 above the bottom inset, gap 12: Previous (56 circle, 1.5 border Cream 40%, Cream chevron-left, "Previous step", disabled and dimmed on step 1) and Next (fills the row, 56 tall, radius 28, Terracotta, Cream "Next" 17/600 + arrow 20; "Finish" on the last step)
- 🟡 3.4.1 — Inline ingredients render INSIDE the step sentence as two-tone chips (2.3.4) (the defining feature). Metric conversion and serving scale apply to chips as before
- 🟡 3.4.2 — Timer token renders inline; idle = Oat pill with Ink text, running = Terracotta countdown with Cream text, completed = Mute pill. On Ink, running and completed pills carry a 1.5 muteOnDark outline (Terracotta and Mute alone are under 3:1 against Ink); the idle outline matches its fill so the pill never changes size
- 🟡 3.4.3 — Tapping a timer token starts a named countdown
- 🟡 3.4.4 — Swipe left/right navigates steps, and the **Previous / Next buttons** sit at the bottom (these replace the earlier tap-the-screen-edges backup; there are no edge taps). Next becomes Finish on the last step
- 🟡 3.4.5 — Screen wake lock is active while Cook Mode is open
- 🟡 3.4.6 — Cook Mode opens Ink dark by default and does **not** follow the system appearance. The Cook settings menu (top-right sliders button) switches light/dark and sets text size (M/L/XL = 28/34/40); both choices are saved (`cook_mode_theme` in `user_preferences`; text size in local storage) and used the next time the user cooks. Post-Cook keeps the theme Cook Mode passed it
- 🟢 3.4.7 — The step position is shown as "Step {n} of {total}" in the top row plus the progress dots (the large 40–56pt step number was retired by the CookMode board)
- 🟡 3.4.8 — Contrast: all text at least 4.5:1 in both themes; timer pill edges and the current dot at least 3:1. At the largest Dynamic Type, step text scrolls rather than clipping and the controls stay reachable
- Note: timer pill and chips use the flex-wrap segment approach, not inline View-in-Text

### 3.5 Prep Mode (🟡)
- Auto-generated checklist from the recipe
- Progress indicator ("2 of 5 complete")
- 🟡 3.5.1 — Checking an item fires the success notification haptic (`notificationAsync(Success)`); unchecking fires the lighter selection haptic
- 🟡 3.5.2 — Inline quantity previews next to each prep item
- ~~🟡 3.5.3 — Affiliate product card(s) appear here, max 2 per surface, with the disclosure line (4.6)~~ — **Off for V1** behind `AFFILIATES_ENABLED` (§4), to be revisited after Amazon mobile app approval. With the flag off Prep Mode has no TOOLS section and no disclosure
- 🟡 3.5.4 — "Finish Prep → Start Cook" carries state without forcing re-navigation

### 3.6 Profile (🟢)
- Stats (recipes / cooked / this week)
- Dietary preferences, default serving size rows
- See §0.2 note re: "Manage subscription"
- 🟢 3.6.1 — Header shows the avatar (initial, or Ink ChefHat when there's no name), the name and a tagline
- 🟡 3.6.2 — The name is tappable and opens a simple edit screen (the shared preference edit header, a single text field, Save). Empty shows "Add your name" in Mute, which opens the same screen. Saving a blank value clears the name
- 🟢 3.6.3 — Name rules: first name, trimmed, max 30 characters, stored in `user_preferences.display_name` (nullable) via `getDisplayName` / `setDisplayName`
- 🟢 3.6.4 — "YOUR DATA" section sits above ACCOUNT, with the caption "Your recipes are stored on this iPhone. Deleting the app deletes them. Export a backup anytime." and an "Export recipes" row
- 🟡 3.6.5 — "Export recipes" writes one Markdown file, `mesa-recipes-YYYY-MM-DD.md`, to the cache directory and opens the iOS share sheet with it (React Native `Share`, `url` option; no new native dependencies). Per recipe: title, source URL, time, servings, category, ingredients, numbered steps as plain text with ingredient and timer chips spelled out, and the notes from the last cook. The row is disabled, with a caption, when there are no recipes

### 3.7 Recipe Detail (🟢 + 🟡)
- Time / servings / tag metadata
- "Start Prep" and "Start Cooking" CTAs
- Ingredients list with "Show all N" expansion

### 3.8 Onboarding — Value Prop (🟢)
- One-sentence value prop + single "Try it" CTA, no account required

### 3.9 Onboarding — Aha Moment (🟡)
- Before/After transform of a real cluttered recipe
- "Use our sample recipe instead" fallback
- 🟡 The transform actually runs (this is the activation moment)

### 3.10 Onboarding — Preferences (🟢)
- Max 3 questions (cook frequency / dietary / skill)
- 🟢 3.10.1 — An optional "What should we call you?" text field sits at the top (first name, max 30 characters, trimmed). It is skippable: leaving it blank is valid and Home then greets without a name ("Evening. Where to?"). It is not a fourth question and never gates "Let's cook"
- No paywall, no forced account

### 3.11 Post-Cook (🟢 + 🟡)
- "How did it turn out?" rating + notes field
- ~~🟡 3.11.1 — Affiliate cards ("Used in this recipe"), max 2, with "via Amazon" attribution~~ — **Off for V1** behind `AFFILIATES_ENABLED` (§4), to be revisited after Amazon mobile app approval. With the flag off Post-Cook ends after the notes field: no section label, spacer or divider
- ~~🟢 3.11.2 — Disclosure line below the cards, with the wording in 4.6 (shown only when cards are)~~ — **Off for V1** behind `AFFILIATES_ENABLED` (§4), to be revisited after Amazon mobile app approval

### 3.12 Cook Mode — Light (🟢)
- Same layout as 3.4, mirrored: Cream background; step text Ink; Exit, counter and settings icon Mute; recipe label, card labels, chip amounts and current dot Terracotta; done dots Ink 55%, upcoming Ink 20%; chips Oat fill with Ink names; Next and You'll need cards Oat fill with Mute text (5.52:1, replacing the old 2.78:1 preview); Previous border Ink 40% with an Ink chevron; Next stays Terracotta. Timer pills keep their light colors (idle and running Terracotta, completed Mute). Card labels in Terracotta are pending design review (Mute is the literal reading)
- Light variant passes contrast; reachable via the Cook settings menu (3.4.6), and remembered for the next cook

---

## 4. Affiliate Implementation (🟢 + 🟡)

> **Off for V1.** Every criterion in this section (Recipe Detail Tools, Prep Mode, Post-Cook, the 2-card cap and the disclosure) is behind `AFFILIATES_ENABLED` in `src/lib/constants.ts`, which is `false` for launch, to be revisited after Amazon mobile app approval. 4.1–4.6 describe behavior with the flag **on** and are not audited while it is off; their absence is not a regression. Tool extraction, stored tools and prices, the click table and the Edge Function are unchanged, so turning the flag on restores this behavior.

- 🟢 4.0 — With `AFFILIATES_ENABLED = false`, no affiliate card, "via Amazon" link or disclosure renders anywhere: Recipe Detail, Prep Mode and Post-Cook hide their tools sections whole (no empty header, spacer or divider), and `AffiliateCard` / `AffiliateDisclosure` render nothing wherever they are used
- 🟢 4.1 — Amazon tag `cookwithmesa-20` present in affiliate link construction
- 🟢 4.2 — Affiliate cards appear ONLY on Recipe Detail ("Tools" section), Prep Mode and Post-Cook — never in the tab bar, never as an interstitial. (This supersedes §0.1's earlier "Prep Mode and Post-Cook only", which contradicted this line.)
- 🟢 4.3 — Max 2 cards per surface (Recipe Detail, Prep Mode, Post-Cook)
- 🟢 4.4 — Card pattern: category icon + product name + "via Amazon"; **NO price** (Amazon Associates doesn't allow a hardcoded or estimated price), NO star ratings. The stored `price` is kept but never rendered
- 🟡 4.5 — Tap opens the partner link in a system web view / share sheet, not an invisible in-app webview
- 🟢 4.6 — Recipe Detail, Prep Mode and Post-Cook each show, whenever affiliate cards are shown, exactly: "Mesa earns a commission on qualifying purchases. As an Amazon Associate, Mesa earns from qualifying purchases." Caption style, centered, Mute (muteOnDark on the Ink Post-Cook surface, where Mute would be 2.3:1). One shared component and constant (`AffiliateDisclosure`, `AFFILIATE_DISCLOSURE`)

---

## 5. Known Gaps From the Validation Report

These were flagged "Missing" in the April report. The audit must explicitly confirm whether each was built. (Duplicates of §3 criteria, consolidated here so none slip.)

- 🟡 5.1 — Screen wake lock (Cook Mode) — was MISSING
- 🟡 5.2 — Inline per-step timers — was MISSING
- 🟡 5.3 — iOS Share Extension (`expo-share-extension`) — was MISSING. Confirm "Share to Mesa" works from Safari/Pinterest/etc.
- 🟡 5.4 — Clipboard auto-detect on Import — was MISSING
- 🟡 5.5 — Haptic feedback on Prep checks + Cook step advance — was MISSING
- 🟡 5.6 — Swipe-to-advance in Cook Mode — was MISSING
- 🟡 5.7 — Light/dark in Cook Mode — was MISSING. Superseded by decision: opens Ink dark, manual toggle remembered (3.4.6); it no longer follows the system
- 🟢 5.8 — Dynamic Type support + Cook Mode text-size slider (M/L/XL)

---

## 6. Backend / Infra (🟢)

- 🟢 6.1 — Supabase project Active (note: free tier auto-pauses ~7 days idle; known dev-friction issue)
- 🟢 6.2 — `verify_jwt` status — **enabled** (`verify_jwt = true` in `supabase/config.toml`, closed as MESA-012). Imports therefore require the client to ship the **legacy JWT anon key** (`eyJ...`) in `EXPO_PUBLIC_SUPABASE_ANON_KEY`; a publishable key (`sb_publishable_*`) is rejected by the gateway as `UNAUTHORIZED_INVALID_JWT_FORMAT` and breaks import with no app-side code change.
- 🟢 6.3 — Recipe parsing/enrichment runs via Supabase Edge Functions (Claude Haiku)
- 🟢 6.4 — EAS build config: `autoIncrement` on, auto-submit to TestFlight

---

## 6a. Privacy (🟢 + 🟡)

- 🟢 6a.1 — No user content (recipe titles, notes, ingredients, names, SQL) in any Sentry event or breadcrumb. Enforced in `src/lib/sentryScrub.ts` (Deno tests beside it), wired in `src/monitoring/sentry.ts`: console breadcrumbs dropped; touch/UI keep component names only; navigation keeps route names only; HTTP keeps method, host and status only; exception text with SQL or drizzle parameters becomes the error class name; `request`, `user`, `extra` and the device name dropped.
- 🟢 6a.2 — `sendDefaultPii`, `attachScreenshot`, `attachViewHierarchy` false; no Session Replay; native iOS auto and network breadcrumbs off. Flag any change to these as REGRESSED.
- 🟡 6a.3 — Confirm on a release build by reading a raw Sentry event after touching a recipe door and forcing a drizzle error.

---

## 7. Launch-Blocking Checklist (the "can we expand beta" gate)

- 🟡 7.1 — JWT reverted to legacy keys and validated clean (gates external TestFlight)
- 🟡 7.2 — No crash in the core flow: Import → Recipe Detail → Prep → Cook → Post-Cook
- 🟢 7.3 — Footer privacy policy link present (App Store submission requirement)

---

*Confidence reminder: 🟡 items cannot be closed by code-reading alone. An audit reporting 🟡 as PASS means "the code appears to implement this" — final closure requires running the flow on-device.*