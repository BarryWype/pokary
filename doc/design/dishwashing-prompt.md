# Implementation brief: washing up at the inn (a free heal)

You are adding a small minigame to **Pocket Mercenaries**: an Expo / React
Native game in this repository (Expo ~58, TypeScript, Zustand, Reanimated 4,
Jest). When heroes come back injured from a wipe, the player can help in the
kitchen of the inn (The Sleeping Boar): **five dirty plates, one at a time,
each wiped with a finger until it is 95% clean**. When the last plate is done,
the innkeeper patches the heroes up: every injured hero is healed and can set
out again.

Why: a wipe injures the whole squad, injured heroes can't join a squad, and
injuries only tick down when *another* run is banked. A guild whose every hero
is injured and that has less gold than a hire (40) can never set out again.
The player rejected free replacement heroes; washing up is the way out, and it
costs time instead of gold.

---

## 0. Before you start

1. Read `AGENTS.md` and follow it. The parts that matter most here:
   - Game rules are pure TypeScript under `src/game/`: no React, no Expo. Every
     rule module has unit tests next to it.
   - Content and tuning numbers live in `src/content/`. A new number goes in
     config there, never inline in a rule or a component.
   - Never put an emoji and words in one `Text` (use `IconLabel`).
     `src/components/noMixedEmojiText.test.ts` enforces it.
   - Never edit `../pocket-quartermaster`.
   - Expo SDK 58: check the versioned docs before touching any Expo or React
     Native API.
2. Owner's working rules:
   - Don't push.
   - Don't start long-running processes (dev servers, watchers).
   - Ask before destructive git commands.
   - Don't hand-edit lockfiles.
   - **No new dependencies.** `react-native-svg` and Skia are not installed.
     `react-native-gesture-handler` is in `node_modules` only as a transitive
     dependency: don't import it. Use React Native's own `PanResponder` (or the
     responder props on a `View`).
   - Keep changes as small as the task allows and follow the existing style.
   - Keep comments to a minimum: explain how the code works, never what changed.
3. Check the git state. At the time of writing, `main` has **uncommitted work
   from another session** (`src/app/index.tsx`, `src/components/InventoryGrid.tsx`,
   `src/components/village/BottomNav.tsx`, `src/components/village/InventoryPanel.tsx`,
   `src/content/village.ts`, `src/theme.ts`, new `src/content/inventory.ts`).
   Don't touch, stash or commit it yourself: ask the owner to commit it first.
   Then create a branch `dishes` for this work and commit at the end of every
   stage.
4. Checks:
   - While working: `npm run test:changed`.
   - Before each commit: `npm test`, `npm run typecheck`, `npx expo lint`.
   - All must pass. The project uses `npx` (no `bun.lock`).

## 1. What exists today (read these)

- **Injuries** (`src/game/profile.ts`): `Profile.injured: Record<heroId, runsLeft>`.
  `bankRun` sets every squad hero to `runRules.injuredRuns` (1, in
  `src/content/locations.ts`) after a wipe, and removes injured heroes from
  `profile.squad`. It only counts injuries down for heroes **not** in the
  banked run's squad. `isInjured(profile, id)` is the check; `setSquad` refuses
  injured heroes.
- **HP is not carried between runs**: heroes are at full HP in the village
  (the overview draws `HpBar` at max, or 0 when injured). So "heal" here means
  **clearing the injury**, nothing else.
- **Where injuries show**: `src/app/index.tsx` (overview squad rows: "Injured";
  roster panel: 🩹 "Injured: sits out the next run"), `src/app/squad.tsx`
  (🩹 badge, not selectable), `src/app/run/summary.tsx` ("The squad sits out the
  next 1 run to heal").
- **The tavern** (`src/components/village/TavernPanel.tsx`): opened by tapping
  the inn on the village frieze; shows the inn renovation row (`Panel` +
  `ItemSlot` + small `Button`), the free recruit, then "Looking for work"
  (hire for gold), and a footer. It lives inside the hall's lower
  `BronzeFrame`, which is a `ScrollView` — so a finger-drag minigame must
  **not** live in that panel (the scroll would fight the wipe).
- **Look**: the worn palette in `src/theme.ts` (`ui`: soot browns, old-bone
  text, dried-blood accents; `bronze`: worn bronze body/highlight/shadow/patina),
  `BronzeFrame` (seeded worn bronze edge tiles, chipped/patina variants),
  pixel art at integer scales (the village frieze: 1 wu = 2 pt), fonts in
  `fonts`. Nothing shines. Haptics via `expo-haptics` (see the renovate button
  in `TavernPanel`).
- **Routes**: Expo Router, declared in `src/app/_layout.tsx` (`Stack.Screen`).

## 2. Owner decisions (fixed: don't reopen them)

1. **No free replacement heroes.** The fix is the dishes.
2. **Plates: 5** (the owner said "4 or 5"; put it in config). **Each must reach
   95% clean** before the next one comes.
3. **The reward is a free heal for the heroes**: every injured hero is
   un-injured at once.

## 3. Open choices (defaults chosen; flag in your report if you'd change them)

- **When it's offered.** Default: **whenever any hero is injured**. Once the
  heal is applied nobody is injured, so the offer disappears by itself until
  the next wipe — no cooldown and no new saved field needed. Alternative the
  owner may prefer: only when **no squad can be formed** (every hero injured),
  so injuries keep their bite for bigger rosters. Make the gate a single
  function (`canWashUp(profile)`) so switching is one line.
- **Cost of a heal.** Default: one wash-up heals **all** injured heroes.
  Alternative: one wash-up heals one hero. Keep it in config
  (`dishes.healsAll: true`) only if it costs nothing extra; otherwise just
  build the default.
- **Progress is not saved.** Leaving the kitchen mid-way throws the plates
  away; coming back starts a fresh stack. It takes under a minute, and this
  keeps the save untouched (no version bump, no migration).

## 4. Rules (pure, `src/game/tavern/dishes.ts` + tests)

Put the numbers in a new `src/content/dishes.ts` (not `village.ts`, which has
uncommitted work on main):

```ts
export const dishesRules = {
  plates: 5,
  cleanTarget: 0.95,
  /** The plate's grime grid, cells per side (the plate is the inscribed circle). */
  grid: 20,
  /** Brush radius, in cells. */
  brush: 1.6,
  /** Dirt removed per cell of finger travel under the brush (dirt runs 0..1). */
  wipePerCell: 0.35,
  /** Grime blobs per plate, min..max. */
  blobs: [3, 6],
};
```

Model:

- `Plate = { kind: PlateKind; dirt: number[]; initial: number }` — `dirt` is a
  flat `grid × grid` array, 0 outside the plate's circle; `initial` is the sum
  of dirt at the start. `PlateKind` is cosmetic (`'trencher' | 'pewter' | 'clay'`:
  wooden trencher, pewter plate, clay bowl), each with its own colours in content.
- `dealPlates(seed): Plate[]` — `dishesRules.plates` plates drawn with
  `createRng(\`${seed}|dishes\`)` (never `Math.random`). Grime = seeded blobs:
  sauce smears (elongated, dirt 0.6–1), grease rings (thin arcs, 1.0 = needs
  more passes), crumbs (single cells, 0.4). Use `profile.seed` and
  `runsPlayed` as the seed so the same wipe gives the same plates (tests).
- `wipe(plate, from, to): Plate` — a stroke segment in **grid units**. Walk the
  segment in steps of ≤ 0.5 cell; every cell within `brush` of a step loses
  `wipePerCell × stepLength`, clamped at 0. A segment of length 0 removes
  nothing: **holding a finger still cleans nothing, only scrubbing does.**
  Returns a new plate (immutable).
- `cleanliness(plate) = 1 − sum(dirt) / initial`, and
  `isClean(plate) = cleanliness(plate) ≥ dishesRules.cleanTarget`.
- `healInjured(profile): Profile` — clears `injured`. If the squad is empty
  afterwards, put the healed heroes back in it (up to `squadSize`, first one
  `front`, others `back`, like `newProfile`) so Set out works straight away.
- `canWashUp(profile)` — the gate from §3.

Tests: dealing is deterministic per seed and differs across seeds; every plate
starts below the target; a zero-length wipe changes nothing; a scrub across the
plate lowers dirt only near the stroke; enough back-and-forth reaches the
target; cleanliness never exceeds 1; `healInjured` clears injuries and refills
an empty squad without touching a non-empty one; `canWashUp` is false with no
injuries.

Tune `wipePerCell` so a plate takes **about 5–8 seconds** of normal scrubbing
on a phone (a test can assert that N zig-zag passes reach 95% and N/3 don't).

## 5. The kitchen screen (`src/app/dishes.tsx`)

A new route, registered in `src/app/_layout.tsx`
(`<Stack.Screen name="dishes" options={{ headerShown: false }} />`), pushed
from the tavern. Full screen on `ui.background`, safe-area padded.

Layout, top to bottom:

1. Header row: title "The kitchen" with the inn's name under it
   (`villageNames.inn`, muted), and a small ✕ `Button` (back to the hall,
   tavern panel open — `router.back()` is enough if the hall keeps its panel;
   check and fix if it lands on the overview).
2. One line of flavour from the innkeeper, muted (content):
   *"Scrub these and I'll see to your lot. Clean, mind — I can tell."*
3. **The washing board**: a `BronzeFrame size="large" frameKey="dishes"` around a
   dark wet-wood board. In the middle, the current plate, as big as fits
   (about 70% of the width, snapped so a grid cell is a whole number of
   points). On the left, the stack of dirty plates still to do (offset discs,
   one per remaining plate); on the right, a drying rack with the clean ones.
4. Under the board: "Plate 2 / 5" and a cleanliness bar (reuse the look of
   `HpBar`, filled in `bronze.body`, with a tick at 95%) and the percentage.

The plate and its grime are drawn **as pixel art from views, no new image
assets**:

- The plate: the grid's circle cells in the plate kind's colours — an outer
  rim ring, a darker inner ring, the well — with a one-cell light edge on the
  top-left and dark on the bottom-right (the same bevel idea as `slotGrid` in
  `theme.ts`). Draw it once; it never changes.
- The grime: one `View` per dirty cell on top, colour from content (sauce:
  old-blood brown, grease: yellowed brown, crumbs: dark umber), opacity
  **quantized to 4 steps** (1, 0.66, 0.33, 0) so it stays pixel-crisp and a
  cell only re-renders when its step changes. Memoize rows/cells so a wipe
  re-renders only the cells it touched. Check performance on a low-end
  Android; drop `grid` to 16 in content if a scrub stutters, and say so.

Wiping:

- `PanResponder` on the plate's box. Convert each move's position to grid
  units, call `wipe(plate, last, now)`, keep `last`. Ignore touches that start
  outside the circle. Throttle state updates to one per frame
  (`requestAnimationFrame`), applying all segments since the last frame.
- A wet cloth follows the finger while it's down: a small pixel-art square of
  cloth (a few views, `ui.text` at low opacity), no emoji.
- When `isClean`: the grime left fades out (150 ms), a short bright glint
  crosses the plate (a pale bar sliding over it, 300 ms — the one place the
  game is allowed a little shine), light haptic, then the plate slides to the
  rack and the next one slides in from the stack. Input is ignored during the
  hand-off. Under `useReducedMotion`, skip the slides and the glint: swap
  instantly.

Finishing:

- After plate 5: success haptic (`notificationAsync(Success)`), apply
  `updateProfile(healInjured)`, and swap the board for a result panel: "The
  innkeeper patches up your heroes", one row per healed hero (class icon, name,
  full `HpBar`), and a `Button` "Back to the hall" (to the hall's overview).

Accessibility: the plate has `accessibilityLabel` "Plate 2 of 5, 63% clean" and
an `accessibilityActions` entry "Scrub" that wipes a fixed zig-zag (about a
quarter of a plate's dirt) per activation, so a screen-reader user can finish.
The screens test uses this action too.

## 6. Hooking it into the game

- **Tavern panel**: when `canWashUp(profile)`, show a row right under the
  header, above the renovation row, in the same shape as the renovation row
  (`Panel` + `ItemSlot` + text + small `Button`): title "Help in the kitchen",
  line "Wash the dishes and the innkeeper will patch up your injured heroes."
  and a button "Wash up" → `router.push('/dishes')`. Pick an existing icon for
  the `ItemSlot`, or a plate/cup pixel icon if one is in `assets/icons/`.
- **Run summary** (`src/app/run/summary.tsx`): after a wipe, add a second muted
  line under "The squad sits out…": "Or help in the kitchen at the inn to heal
  them now."
- **Guild overview** (`src/app/index.tsx`, only once the uncommitted work there
  is committed): when nobody can set out because everyone is injured, replace
  the hint line with "Everyone's hurt. The innkeeper at the inn might help."
- All strings in `src/content/dishes.ts`.

## 7. Tests

- `src/game/tavern/dishes.test.ts`: everything in §4.
- `src/__tests__/screens.test.tsx`:
  - the tavern shows "Help in the kitchen" only when a hero is injured;
  - "Wash up" opens the kitchen; triggering the plate's "Scrub" action until
    each plate is done walks through all 5 plates; at the end
    `profile.injured` is empty and the healed heroes are in the squad;
  - leaving with ✕ midway heals nobody and keeps the injuries.

## 8. Done means

- `npm test`, `npm run typecheck`, `npx expo lint` all green; committed on
  `dishes` (not merged, not pushed).
- `npx expo export --platform android` bundles.
- On a device: scrubbing feels responsive with no lag, a held finger cleans
  nothing, each plate takes a few seconds, grime is crisp pixels (no blur) at
  2×/3×, the page doesn't scroll while wiping, the wiped-out guild can set
  out again after the last plate.
- Report: the tuned `wipePerCell` and seconds per plate, the `grid` size you
  kept, the gate you used (§3), files touched, test count, screenshots
  (tavern row, a half-clean plate, the result panel), and anything you changed
  from this brief and why.
