# Mesa — Device Test Plan

One checklist for every manual device check from Cook Mode v2, Round A, the privacy round, Round B and Round C, plus onboarding and the first-run flow. It runs in the order of a real test session: a fresh install, then importing, then cooking, then settings, then the edge cases, then upgrades, release-only and server checks.

Each item is a checkbox. Items marked **[Release]** need a release or TestFlight build (Sentry only reports from release builds with `EXPO_PUBLIC_SENTRY_DSN`, the build number only comes from EAS, debug rows only disappear in release). Everything else works on a development build.

Criterion numbers in brackets (3.4.6, 6a.11…) point to `ACCEPTANCE_CRITERIA.md`.

---

## 0. Before you start

- [ ] A development client (`expo run:ios` or an EAS development build); Mesa doesn't run in Expo Go. Rebuild it whenever a native dependency changes: gesture-handler, Reanimated, expo-audio, expo-application and Sentry are native, and a Metro reload won't pick them up. After pulling, run `npx expo start -c` once
- [ ] A TestFlight build of the same commit for the **[Release]** items
- [ ] For the Sentry items in section 13: a throwaway preview or release build with a temporary trigger (a test error, a forced drizzle failure, `Sentry.nativeCrash()`, a broken Home query). A normal release build has no way to cause them
- [ ] Devices: an iPhone SE (2nd or 3rd generation, 375pt) and a 6.1" iPhone. Display Zoom on the SE for the narrowest layout
- [ ] Test material ready:
  - a recipe link with long ingredient names ("1 1/2 cups all-purpose flour"), timers ("5 to 6 minutes") and prep tasks
  - a recipe with more than 20 steps
  - a page with no recipe on it, and a link that 404s
  - a cookbook photo saved as HEIC, and a library photo with GPS location data
  - a link on the clipboard
  - music or a podcast playing in another app (for timers)
- [ ] Supabase project is Active (the free tier pauses after ~7 days idle and silently breaks imports and pictures)

---

## 1. Fresh install and onboarding (3.8–3.10)

Delete Mesa first, then install.

- [ ] Onboarding opens before the tabs. No nav, Cream background
- [ ] Screen 1: "mesa" wordmark top left, "01 / 03" top right. "Just the / recipe." on exactly two lines, the body, and the three rows "No ads", "No life stories", "No account needed". The headline rises in and fades (300ms)
- [ ] "Get started" opens screen 2: Back button top left, "02 / 03". The recipe-site card, then the Ink Mesa card with "3 cloves garlic" in a chip that doesn't break across lines
- [ ] "Next" opens screen 3: "03 / 03", "What should we call you?", an empty First name field with given-name autofill offered and words capitalized
- [ ] With the keyboard up, the "Let's cook" bar sits just above the keyboard and the field stays visible
- [ ] Back works from screens 2 and 3. Going back doesn't replay the headline rise (expected)
- [ ] "Let's cook" with a name lands on Home in its first-run state, greeting "{Morning|Afternoon|Evening}, {name}. Add your first recipe."
- [ ] Reinstall and tap "Let's cook" with the field empty: Home greets without a name ("Evening. Add your first recipe.")
- [ ] Kill and relaunch: onboarding doesn't show again
- [ ] There's no preference question, no "AD" mock, no sample recipe and no progress dots anywhere

## 2. First-run Home (3.1)

- [ ] Three doors: 01 Paste a link (Terracotta), 02 Snap a photo, 03 Type it in, a bottom rule, and the note "Cook again and Try new show up here once you have recipes." No search button
- [ ] On the first Home appearance after launch the doors rise and fade in, 40ms apart, once. Switch tabs and back: no replay
- [ ] Pressing a door nudges its arrow right; releasing returns it
- [ ] The greeting ticks over without leaving Home: open at 11:59, wait past noon, it reads "Afternoon…" (MESA-011). Background and return: correct on focus
- [ ] The nav's active pill slides and resizes between Home, Recipes and Profile with a small spring, no hitch from a stale position
- [ ] Recipes tab with no recipes: only the header row, then "No recipes yet.", "Paste a link, snap a photo, or type one in." and a Terracotta "Add a recipe" pill that opens Import on Link (3.2.4, MESA-006)

---

## 3. Import (3.3)

### Entry points and the sheet
- [ ] "Paste a link" opens Import on Link with the field focused. "Snap a photo" opens Photo, "Type it in" opens Type
- [ ] The nav "+" turns into an x while Import is open (from the nav, Home's doors, the Recipes "+" or the empty library button) and back when it closes
- [ ] Close, a scrim tap and a drag down all close the sheet with its slide-out. Dragging from the band just under the grabber works
- [ ] Switching Link / Photo / Type keeps the sheet open and keeps what was typed in each mode
- [ ] The sheet rides above the keyboard. On the SE, Type's box shrinks to 120 before the sheet scrolls

### Link
- [ ] With a link on the clipboard and the field empty, the system "Paste" control shows inside the field. Tapping it fills the field with no "Allow Paste" prompt, and it hides once the field has text. Nothing asks to paste when the sheet opens
- [ ] "Import recipe" is disabled only while the field is empty
- [ ] Typing "hello" and importing shows "That link doesn't look right." / "Check the link and try again." at once, with no network request
- [ ] "cooking.nytimes.com/recipes/…" and "www.seriouseats.com/…" typed without https import the whole link
- [ ] A real recipe link imports end to end and its picture shows
- [ ] **[Release]** A link import works on the TestFlight build too (the build must carry the legacy JWT anon key, not a publishable key; see the `verify_jwt` watch-list entry in BUGS.md, 7.1)

### Share extension (5.3)
- [ ] With Mesa force-quit, share a recipe URL from Safari: Import opens with the link filled in and Home visible behind the scrim. Close, scrim tap and drag all return to a working Home
- [ ] With Mesa open on Recipe Detail, share a URL: Import opens over Detail and closing returns to Detail

### Photo
- [ ] Take a photo and Choose from library open over the sheet. Picking goes straight to Loading (no Import button)
- [ ] A denied camera or photos permission shows the Alert with Open Settings
- [ ] A HEIC photo imports
- [ ] A GPS-tagged library photo imports; the saved picture in `recipe-photos` has no GPS or EXIF and the right orientation (6a.7)

### Type
- [ ] Pasted text imports; the "{n} / 20,000" counter appears from 15,000 characters
- [ ] Retrying a text import after a cancel or a failure leaves only one recipe (importing the same text twice after a success does make two; only links are matched as duplicates)

### Loading, cancel and success
- [ ] Loading card: the four icons draw and cycle every 2s with no seam at the end of the chef-hat or carrot draws; the soup's steam bobs. The link shows without "https://"
- [ ] Cancel during the request returns to the same mode with the input kept
- [ ] Cancel right as the request finishes: no recipe is left in Recipes and no file is left in `recipe-photos`
- [ ] After a photo import succeeds, fails or is cancelled, `Library/Caches/ImagePicker` and `Caches/ImageManipulator` hold no leftover files
- [ ] Success: the check draws, the card fades, Recipe Detail opens, and Back goes to the tabs
- [ ] Importing a link that's already saved opens the saved recipe instead of importing twice

### Errors (3.3.12)
- [ ] A page with no recipe: "No recipe found." with "That page didn't have a recipe Mesa could read…"
- [ ] A link that 404s or won't load: "Couldn't open that page." / "The site didn't load for Mesa. Check the link, or try a photo or the pasted text."
- [ ] Rate limit (429): the server's own message under "No recipe found."
- [ ] "Try another link" restores the old link; "Use a photo" and "Type it in" switch mode
- [ ] Close is tappable in the error state

---

## 4. Recipes list (3.2)

- [ ] Rows are 88 tall with a 1px rule, newest first. Two imports in the same second list in insert order
- [ ] No "0 recipes" flash while loading (skeleton rows instead)
- [ ] The last row clears the floating nav; the status bar strip is opaque Cream
- [ ] Search matches titles and ingredients; "Show all recipes" clears a search with no results
- [ ] Home's search button opens Recipes with the search empty and focused; Browse all opens it empty

## 5. Recipe Detail (3.7)

- [ ] With no photo, tapping the Oat area opens the add-photo sheet. Change Photo replaces the picture and removes the old file
- [ ] The compact title bar appears once the photo scrolls under the buttons; the status bar style matches
- [ ] More menu: Edit Recipe (opens and saves), View Original, Add / Change Category, Change Photo, Delete Recipe
- [ ] With affiliates off, Detail ends after the ingredients: no "TOOLS" label and no disclosure, even for a recipe with 3+ tools (4.0)
- [ ] Units starts on Profile's Default units. Changing it here carries into Prep and Cook Mode, doesn't change Profile, and reopening the recipe starts on Default units again
- [ ] Servings offers 0.5x / 1x / 1.5x of the yield; the choice carries into Prep and Cook Mode
- [ ] Ingredient checks: tapping anywhere on a row toggles it. Leave, kill and relaunch: still checked. Reopening shows them at once with no animation and no "0 of N" flash
- [ ] "Start cooking" opens Prep Mode only when the recipe has prep tasks, otherwise Cook Mode

## 6. Prep Mode (3.5)

- [ ] Light haptic on each row tap; the progress bar slides; the status crossfades to "All set. Time to cook."
- [ ] Amounts sit inside the task text in bold, scaled and converted; badges show "{n} min" or the text as written ("overnight")
- [ ] Checks survive leaving, relaunching and Exit from Cook Mode
- [ ] "Start cooking" opens Cook Mode with the same scale and units
- [ ] Back returns to Recipe Detail

---

## 7. Cook Mode (3.4, 3.12)

### Look and theme
- [ ] Both themes against the Dec 9 board: top row (Exit, "Step n of N", Aa, toggle on the 24 margin), dots, recipe label, step text, chips, Next card, Previous and Next
- [ ] Fresh install (no saved theme): Cook Mode follows the system appearance and changes live from Control Center
- [ ] After tapping the toggle, the choice persists into the next cook and the system setting is ignored
- [ ] Toggling: the old background fades over the new one with no one-frame flash on the second and later toggles; the sun/moon icon turns in

### Text size
- [ ] Aa cycles 24 → 28 → 32 → 24; VoiceOver reads "Text size, Regular/Large/Extra large. Double tap to change."
- [ ] The choice survives a relaunch, and the first paint is already at the saved size (no jump from 24)
- [ ] On a device upgraded from a build that saved "L" or "XL", Cook Mode opens at 28 or 32

### Chips and timers
- [ ] Chips: one that shrinks, one that wraps inside itself at 85%, and a long chip followed by a comma, at 24 and 32 on the SE, in both themes. Nothing runs past the 24 margin
- [ ] Metric and scaled recipes: chip amounts and the Next preview agree
- [ ] Timer idle: the step's phrase with an outline; a long phrase ("5 to 6 minutes") wraps inside the token at 32
- [ ] Tap to start: "m:ss" countdown in tabular numbers with the Clay / Terracotta fill. Tapping a running timer cancels it
- [ ] Finished: bell and "Time's up", the completion haptic, and a ring pulsing every 1.6s on the current step. Tapping returns it to idle
- [ ] All four timer VoiceOver labels are right, and each token has a 44pt tap target

### Timer sound (3.4.10)
With music or a podcast playing in another app:
- [ ] Ring/silent switch on **silent**: no chime, the haptic still fires
- [ ] Switch on **ring**: the chime plays over the music without stopping or ducking it
- [ ] App in the background: the notification's sound follows the switch
- [ ] No "[timer] failed to configure audio mode" in the logs

### Navigation
- [ ] Swipe left and right between steps; Medium haptic on Next, Light on Previous; the screen stays awake
- [ ] Double-tap Next mid-recipe goes two steps on; Next then a quick Previous returns; hammering both keeps counter, dots and content in agreement
- [ ] Start a drag during a slide, one that commits and one that doesn't, including at the first and last steps: no flash of the old step, no snap mid-drag, dots match the counter
- [ ] Double- and triple-tap Next on the second-to-last step: it lands on the last step and doesn't finish. A deliberate tap on Finish does
- [ ] Over-swiping the last step does nothing
- [ ] A recipe with more than 20 steps: no dots, the label doesn't move, VoiceOver skips the dots
- [ ] Exit returns to the previous screen (Prep Mode when the cook started there, otherwise Recipe Detail) and keeps the ingredient and prep checks
- [ ] Unnamed step ingredients show in a "You'll need" card under the step text

## 8. Post-Cook (3.11)

- [ ] Finish always opens Post-Cook, in Cream even after a dark cook. Ingredient and prep checks for the recipe are cleared
- [ ] Swipe-back and other back actions do nothing; Done lands on the Home tab
- [ ] The celebration plays once, about 2.2s, with the success haptic at the burst; a tap completes it. Check whether the burst lines cross "COOKED TONIGHT"
- [ ] "Nice work." stays on one line at the largest text size and on a Display Zoom SE, shrinking rather than showing an ellipsis
- [ ] Stars: a tap pops the star and fills only the newly filled stars left to right; re-tapping mid-ripple finishes it; tapping the star that matches the current rating clears it. VoiceOver reads "Rate n stars" and skips the hat tile
- [ ] The rating saves on tap; notes save, including when Done is tapped less than 500ms after typing, and after rating then clearing
- [ ] Re-cook a rated recipe: the last rating and notes are prefilled, the stars show filled at once with **no ripple**, and only a tap animates them
- [ ] With the keyboard up, tapping empty space dismisses it so Done is reachable
- [ ] No affiliate cards or disclosure after the notes (affiliates off)

## 9. Home after cooking

- [ ] With recipes but nothing cooked: "Ready to cook?", 01 Try new, 02 Browse all and the "Cook again shows up here…" note
- [ ] After a cook: "Where to?", 01 Cook again ({title} · {time}), 02 Try new (hidden once everything is cooked), Browse all. Updates live after a cook or an import

---

## 10. Profile and settings (3.6)

- [ ] Stats: "{n} RECIPES" counts every saved recipe; "{n} COOKED" counts distinct recipes cooked (cook one recipe twice: it counts once)
- [ ] Name row shows the saved name with a chevron, or "Add" with none
- [ ] Edit name: the sheet "Your name" opens prefilled, with given-name autofill and words capitalized. Save closes it and the Name row and Home's greeting update. Saving it empty clears the name and the row reads "Add". The field stops taking characters at 30
- [ ] Default units: switching US / Metric saves at once and drives Recipe Detail, Prep and Cook Mode (see 5)
- [ ] Export recipes opens the share sheet with `mesa-recipes-YYYY-MM-DD.md`; with no recipes it's disabled with "Import a recipe to export a backup."
- [ ] Open the exported file: each recipe has its title, source link, time, servings, category, ingredients, numbered steps with the chip and timer text spelled out, and the last cook's notes
- [ ] Privacy policy opens the /privacy page; Contact support opens a mail draft to support@cookwithmesa.com
- [ ] No account, sign-in, subscription or affiliate wording; no cooking frequency, dietary, skill, serving size, timer sound or rating prompt rows
- [ ] Dev build: "Open Onboarding (debug)" opens onboarding; "Component Showcase (debug)" opens the gallery
- [ ] **[Release]** The debug rows are absent (MESA-002)
- [ ] **[Release]** The version line reads "Mesa {version} ({build})" with the build number of the installed binary (the TestFlight build number), not app.json's

---

## 11. Edge cases

### Largest text size on an iPhone SE (AX5, and Display Zoom)
- [ ] Onboarding 1: both headline lines show, nothing cut. Onboarding 2: the chip stays on one line and shrinks, "3 cloves" shrinks with it, no ellipsis. Onboarding 3: field visible with the keyboard up
- [ ] Home: door titles wrap to at most two lines and rows grow
- [ ] Import: segment labels, error pills and the Loading card don't clip
- [ ] Recipe Detail at AX3–AX5: the "x of N" count drops under "Ingredients", right-aligned; "Ingredients" doesn't break mid-word; the title is at most two lines; the servings and units groups wrap
- [ ] Prep Mode and Post-Cook scroll fully and the last row clears the action bar
- [ ] Cook Mode at 32: the step scrolls, the fade ends above the Next card, Previous and Next stay reachable, the top row doesn't collide, a 20-step recipe still fits its dots
- [ ] Profile and the Edit name sheet scroll without clipping; rows grow

### Reduce Motion (turn it on and off while the app is open)
- [ ] Onboarding headlines appear without rising
- [ ] Home doors appear at once; the arrow doesn't nudge
- [ ] Nav pill jumps; the "+" switches to x without turning
- [ ] Import: a static cooking pot while loading, the check appears at once, the sheet fades instead of sliding
- [ ] Cook Mode: dots, theme crossfade and icon change are instant, no ring
- [ ] Post-Cook: the hat is fully drawn with no pop or burst; stars fill at once
- [ ] Checkboxes and Prep's bar change instantly

### VoiceOver
- [ ] Onboarding counter reads "Step 1 of 3" (2, 3); each onboarding card reads as one element
- [ ] Home doors read as "Cook again, {title}" etc.
- [ ] Import: focus can't reach the screen behind; Close is reachable and the escape gesture closes the sheet; focus lands on the title (or Close in the error state); Loading announces "Importing. Reading the recipe."; the error headline and body are announced
- [ ] Ingredient and prep rows read as checkboxes with their state; segments read as radio buttons; Prep's bar reads as a progress bar
- [ ] Cook Mode: activating Next or Previous fast, including on the second-to-last step, shows no blank frame and never finishes
- [ ] Profile stats read as "{n} recipes", "{n} cooked"

### Offline and service problems
- [ ] Airplane Mode, link import: the existing offline message under "No recipe found."
- [ ] A link-imported recipe's picture still shows offline (pictures live on the phone, 6a.5)
- [ ] A paused Supabase project: imports fail with the service message, saved recipes and pictures still show

---

## 12. Upgrading over an older build

- [ ] **[Release]** Install the TestFlight build over a build that has local photos: thumbnails and Detail heroes still show, and the rows read `recipe-photos/…` (6a.11)
- [ ] **[Release]** Over a build that has bucket-image recipes: the pictures move to the phone shortly after launch, the list order doesn't change and the UI doesn't stall. With Airplane Mode on at that first launch, they move on a later one (6a.8)
- [ ] Photos survive a backup restore (the container path changes)
- [ ] Deleting a link-imported recipe and a moved-picture recipe removes their files from `recipe-photos`
- [ ] The last TestFlight build before the privacy round (commit 6c32915) against the new function: recipes still import, with the placeholder picture

---

## 13. Release-only checks

- [ ] **[Release]** Sentry: with a recipe "Pancakes" that has a note, tap "Cook again, Pancakes" and trigger a test JS error. The touch breadcrumb reads "Touch event within element: <ComponentName>"; "Pancakes" appears nowhere; no console breadcrumbs; no user IP and no `contexts.device.name` (6a.1–6a.3)
- [ ] **[Release]** A forced drizzle failure: every exception value reads "Error", with no SQL or note text anywhere in the raw event
- [ ] **[Release]** A forced native crash, then relaunch: no native touch, network or lifecycle breadcrumbs; user is the install ID only
- [ ] **[Release]** Errors and crashes still arrive; no transactions, app-start, frame or profiling data (6a.9)
- [ ] **[Release]** A failing Home query sends one event "Home data query failed: {query}" with `area=home-data`, no recipe title or SQL, and Home still renders
- [ ] Privacy manifest: run `npx expo prebuild --platform ios --no-install` in a scratch copy. The app's `PrivacyInfo.xcprivacy` lists exactly Crash Data, Device ID, Photos or Videos and Other User Content (not linked, not tracking, App Functionality) and the four required-reason API entries; the share extension's declares no collected data (6a.12)

## 14. Server and dashboard (no device)

- [ ] After the migration and deploy (`docs/DEPLOY_PRIVACY.md`): `import_usage` has no `ip` column, holds 64-character hex `ip_hash` values, and no row older than 2 days
- [ ] Unset `IP_HASH_SECRET` briefly: imports still work, with a single warning line
- [ ] Function logs for a successful import, a failed page fetch, a blocked URL and a rate-limited request show hosts only: no URL, IP, UUID or reply text
- [ ] Logs Explorer `function_edge_logs`: check whether the gateway records client IP or `x-mesa-device` headers
- [ ] After deleting the `recipe-images` bucket: a recipe that hadn't moved shows the placeholder once and makes no further requests
- [ ] Sentry project settings: "Prevent Storing of IP Addresses" on, default data scrubbers on
- [ ] The hosted privacy policy and the App Store privacy answers match the manifest above and don't promise affiliate links
