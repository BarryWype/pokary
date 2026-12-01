# Act I, part 1: the escape, the goblin trail and Odda — implementation prompt

You are implementing the opening of **Pocket Mercenaries** (Expo ~58, React Native, TypeScript, Zustand, Reanimated 4, Jest). The design is `doc/design/early-game-progression.md` (read §1 to §3.1b, §5 and §6 first). This prompt builds the story up to **Odda giving the guild her food quest**. The Hunting Woods, Tamsin, the ravine and the rest come in later prompts.

What the player will get, start to finish:

1. **The escape.** The new-game pick becomes "who carries the wounded captain out". The heroes not picked stay behind to hold the line.
2. **The ransacked tavern.** A dark inn on the frieze, and one small fight in its cellar (today's first-fight tutorial).
3. **The Goblin Trail.** A short story map (5 rooms, no keys, no torches) ending at the goblins' camp, where Odda is tied up.
4. **Odda.** Rescued, she gives the guild the inn, **heals the heroes for gold at a lifelong discount**, and asks for food.
5. **The bridge.** Until the later parts exist, everything the game has today opens once Odda is rescued, so the game stays playable.

Keep everything not named here working, and keep the tests green.

## 0. Before you start

- Work on a new branch from `main`: `act-one-1`. Don't merge it. Ask before anything destructive in git.
- Don't start long-running processes. Don't hand-edit lockfiles. **Never modify** `../pocket-quartermaster` (copying assets out of it is fine).
- No new dependencies.
- **Saves:** we are before the first public build. Bump `SAVE_VERSION` from 7 to **8** in `src/game/migrations.ts` and **reset** older saves (the 7 → 8 step returns a fresh save, which lands on the new-game screen). Test that step. No field-by-field migration.
- Every number is a **placeholder to tune**. Put each in `src/content/`, typed and commented `PLACEHOLDER, tune`, never inline.
- **Show, don't tell** (design §6): mechanics are met in play. Text is only for the story beats, in short portrait cards (1 to 3 lines each, never more than 3 cards in a row).

### What exists today (checked on `new-dungeons` at 7677668)

- **New game:** `src/app/index.tsx` shows the offer (one hero per base class, `startingOffer` / `heroOffer`) when there's no profile; "Hire these 3" calls the store's `startGame(picked)`, which runs `newProfile(offer, picked, seed)` (`src/game/profile.ts`).
- **Locations:** `src/content/locations.ts` (`LocationDef`, `locations`, `mapRules`, `runRules`, `lootRules`); unlocks in `src/game/locations.ts` (`isUnlocked`, `unlockedLocations`, `newlyUnlocked`). Set Out panel: `src/components/village/SetOutPanel.tsx`.
- **Maps:** templates in `src/content/templates/*.ts`, parsed by `parseTemplate` and filled by `generateMap` (`src/game/dungeon/generate.ts`). `src/game/dungeon/templates.test.ts` asserts every template has exactly one S, G, D and X and a boss door.
- **Runs:** `startRun` (`src/game/dungeon/run.ts`) puts the squad at **full HP**; `bankRun` (`src/game/profile.ts`) banks a run. A wipe marks the squad `injured` for `runRules.injuredRuns` runs; the dishwashing (`src/game/taverns/dishes.ts`, `healInjured`, `/dishes` route) clears injuries for free.
- **Free recruit:** `bankRun` opens `profile.freeRecruit` after the first run (`runsPlayed === 1`).
- **Hall:** `src/app/index.tsx` with the frieze (`src/components/village/VillageFrieze.tsx`), panels in `src/components/village/` (`TavernPanel`, `ShopPanel`, `SitePanel`, `SetOutPanel`…), building ids in `src/content/village.ts`. The inn's art has a `_lights` layer and a smoke emitter.
- **Tutorials:** first fight in `src/app/run/fight.tsx` (`profile.seenTutorial`), build tutorial (`seenBuildTutorial`, starts on gold), map legend (`seenMapLegend`). The menu (`src/app/menu.tsx`) can replay each.
- **UI pieces:** `BronzeFrame`, `Dialog`, `Panel`, `Button`, `HpBar`, `IconLabel` in `src/components/`. Pixel effects through `PixelFx` / `useFxQueue` and the names in `src/content/fx.ts`.
- **Portraits:** Pocket Quartermaster's character art is under `../pocket-quartermaster/assets/characters/`.

## 1. Story state (pure, tested, `src/game/story/`)

- Add `profile.story`:

  ```ts
  type StoryState = {
    /** Beats reached, in order; each set once. */
    flags: { escaped: boolean; cellarCleared: boolean; oddaRescued: boolean };
    /** Story cards already shown (ids from content/story.ts), so none plays twice after a restart. */
    seenCards: string[];
  };
  ```

  Keep `flags` a record so later parts only add keys.
- `storyBeat(profile)`: `'escape' | 'cellar' | 'trail' | 'odda'` (the furthest beat reached), for screens and tests.
- `bankRun` sets the flags from the run's **location** and **status**: a `won` run in `tavernCellar` sets `cellarCleared`; a `won` run in `goblinTrail` sets `oddaRescued`. Nothing else sets them.
- **The bridge** (`src/content/story.ts`): `export const storyBridge = { afterOdda: true }`. While true, every gate in §2 that says "after Odda" opens exactly as the game works today. Later parts turn pieces of it off. Put the check in one helper, `bridgeOpen(profile)`.
- Tests: the flags follow the runs (won sets, left and wiped don't), `storyBeat` for each stage, `bridgeOpen` false before Odda and true after.

## 2. Gates

| Thing | Before Odda | After Odda (bridge) |
|---|---|---|
| Set Out panel | Only open story places: the cellar, then the trail. **Locked locations aren't shown at all** in this stage. | As today: the caves open, the cemetery and mine with their own unlocks and padlocks. |
| Tavern panel (tap the inn) | A "Boarded up" panel: the card's line again, nothing to do. | Today's panel, plus **healing** (§5). Hiring, renovations and the dishwashing as today. |
| Shop | The frieze's shop is hidden or shuttered (tag "Shuttered"), its panel not reachable. `/shop` redirects home. | As today. |
| West and east sites | "Rubble." Nothing to do. | As today (the workshop's gold-triggered tutorial still works). |
| Free recruit | Never. | On the **first run banked after Odda's rescue** (not `runsPlayed === 1`). |
| Inn art | Dark: no lights layer, no smoke. | Lit, as today. |

- `LocationDef.unlock` gains `flag?: keyof StoryState['flags']`. The cellar: `{ flag: 'escaped' }`, hidden once cleared. The trail: `{ flag: 'cellarCleared' }`, hidden once Odda is rescued. The caves: `{ flag: 'oddaRescued' }` (today `null`). Cemetery and mine keep their conditions and also need `oddaRescued`.
- A `story` location that's done disappears from the Set Out panel (it's a one-time place).
- Tests: `isUnlocked` with flags, the Set Out list at each beat, the free recruit firing on the first run after Odda and not before.

## 3. Small story maps

### 3.1 Location and template support

- `LocationDef` gains:
  - `kind: 'story' | 'dungeon'` (later parts add `'repeatable'`). Existing locations are `dungeon`.
  - `daylight?: true`: no torches. The torch chip is hidden, darkness never rises. (Set the run's torches high internally or skip the check, whichever is cleaner.)
  - `enemyScale?: number`: multiplies every room's enemy HP and damage, on top of today's scales.
  - `endRoom?: { enemies: string[]; scale?: number }`: the X room's enemies, by mob or boss id, instead of the pools' boss.
  - `endLoot?: { gold: number; items: string[]; gear?: { slot: 'weapon' | 'armor' | 'helmet' | 'offhand'; rarity: 'common' } }`: a fixed hoard for the X room, instead of `bossLoot`.
- **Small templates:** a template may have **no G, D, wings or boss door**: just S, outer rooms and X. Add a `small: true` flag on `MapTemplate`, have `generateMap` skip the gate, antechamber and wing logic for it, and split `templates.test.ts`: dungeon templates keep today's assertions; small templates assert one S, one X, no locks, everything reachable, and a room count within 2 to 6.
- **Story wipes don't hurt:** for a `story` location, `bankRun` on a `wiped` run sets no injury and records no wounds (§5). The place stays open, ready to retry.

### 3.2 The cellar (`tavernCellar`)

- Template: 2 rooms, S and X, side by side (`small`). The X room is **2 goblin runts** at `enemyScale` 0.6 (`endRoom`).
- `kind: 'story'`, `daylight`, `pools: ['goblinWarren']`, `endLoot: { gold: 5, items: [] }`.
- It's the player's first fight, so today's first-fight tutorial plays in it, unchanged.

### 3.3 The Goblin Trail (`goblinTrail`)

- One `small` template, **5 rooms**: the way in, one fight, then a **fork of two rooms side by side** (each shows its enemy preview, so the player makes a first choice), both leading on to the camp (X). Draw it in `src/content/templates/trail.ts` in today's template format.
- `kind: 'story'`, `daylight`, `pools: ['goblinWarren']`, `enemyScale` **0.6**, `threatWeights: {}` (no threats yet).
- Rooms: the first room and one fork room are fights; the other fork room is a loot room (a dropped sack). Force these types for this template rather than drawing them by weight (a `fixedTypes` map on the template, or the location; your choice).
- The camp (X): a new mob, **goblin raid leader** (`goblinRaidLeader`, goblinoid, tier 1, about 30 HP and 5 damage before scaling, `goblinWarren` strength), with **2 goblin runts**. Use the `miniBoss` scale.
- `endLoot`: **25 gold**, 1 `healingPotion`, 1 common weapon (random, any class, like the shop's piece).
- XP as normal fights and the mini-boss's as a boss's.
- Art: an emblem and a vignette for the Set Out card (a muddy track into dark trees, a dropped tankard) and a floor tile `map/forest_floor` (the woods will reuse it), in the style of `doc/dungeons/source/art.js` (palette `C`, whole pixels, flat colours, no anti-aliasing). Export like the dungeons' art.

## 4. The escape and the story cards

### 4.1 Story cards

- Content in `src/content/story.ts`: each card `{ id, speaker: string | null, portrait: ImageSourcePropType | null, lines: string[] }`, and the sequence each beat plays.
- A `StoryCard` component: a `BronzeFrame` card over the screen, portrait on the left (pixel-crisp, nearest-neighbour), speaker name in the accent, 1 to 3 lines, one "Go on" button. A tap anywhere advances. Fades in, no long animation. Skippable as a whole ("Skip" in a corner).
- Each card is recorded in `story.seenCards` when shown, so nothing replays after a restart. The menu gets **"Replay the story so far"**, which plays every seen card in order (without changing state).
- **Portraits:** pick from `../pocket-quartermaster/assets/characters/` and **copy** them into `assets/images/portraits/`: one for **Odda** (a tavern keeper, middle-aged, sturdy) and one for **the captain** (wounded). Keep their pixel style; don't recolour. If nothing fits one of them, use none and say so. Report which files you picked.

### 4.2 The escape (new-game screen)

- Title: **"Who carries you out?"** One line under it: *"The lord sold the pass. The company is finished. Choose three to get you out; the rest will hold the gap."*
- The offer and the picking stay as today. The button reads **"These three"** (`Hire these 3` today).
- After picking, before the hall: the escape cards.
  1. (No speaker) *"The lord's men opened the gate and stood aside. You took a blade in the side in the first hour."*
  2. (A hero you picked, by name) *"You're the company now, Captain. Get out, keep the name alive, and make him pay."*
  3. (No speaker) *"{the names of the heroes you didn't pick} turn back toward the gap. You don't look back."* — generated from the offer, names joined naturally ("Hilde, Krag and Mercy").
  4. (No speaker) *"At dawn, a tavern on the old road. The door is smashed, the tables overturned. Muddy little footprints everywhere."*
- Then the hall opens on the dark inn. Set `story.flags.escaped`. The Set Out button pulses once (reuse the unlock glint).

### 4.3 The other beats

- **Cellar cleared** (back in the hall): one card, *"Goblins. They took someone, and the tracks lead into the trees."* The trail appears on the Set Out panel with the unlock glint.
- **Odda rescued** (on the run summary, or when the hall regains focus, whichever reads better; say which you chose):
  1. **Odda**: *"Took you long enough. They were going to eat me, I think."*
  2. **Odda**: *"The inn's yours, as long as you keep the goblins off it. I'll patch your lot up for half what I'd charge anyone else. Not for free, mind: I can't afford free."*
  3. **Odda**: *"And bring me food. They took every scrap. I can't cook with nothing."*
- After the Odda cards, the inn lights up on the frieze (the existing lights cross-fade and the smoke starts), with the existing renovation burst (`villageFx.renovate`) once.
- The food quest is only told here. Its meter and the woods come in part 2.

## 5. Healing at the inn (design §3.1b)

Heroes keep their wounds between runs, and Odda heals them for gold.

### Rules (`src/game/taverns/heal.ts`, tested)

- Add `profile.wounds: Record<heroId, number>`: **HP missing**, not HP left, so a level-up or new gear doesn't break it. Missing or 0 means full health.
- `startRun` starts each hero at `maxHp - wounds` (clamped to at least 0). A hero whose wounds equal or exceed their max HP is **knocked out**.
- `bankRun` records each squad hero's wounds from the run's end HP (`maxHp - hp`, a hero who was `out` is at max). **Before Odda is rescued, and on story maps, no wounds are recorded**: the escort patches itself up on the road.
- **Knocked-out heroes can't join the squad** (`setSquad` refuses them, and the squad drops them like the injured today).
- **This replaces the injury rule.** A wiped squad is now knocked out (0 HP) instead of `injured` for a run: remove `injured`, `runRules.injuredRuns` and their uses, and keep the behaviour through wounds. Nothing makes a hero wait any more: gold or the dishwashing always gets them back. (Design §3.1b: "no waiting mechanics".) Flag it in your report if you see a reason to keep `injured`.
- Price in `src/content/heal.ts`:

  ```ts
  export const healRules = {
    goldPerHp: 0.3,      // full price, per HP missing
    minPerHero: 1,       // a scratch still costs a coin
    oddaDiscount: 0.5,   // her lifelong discount: half price, never free
  };
  ```

  `healCost(profile, heroId)` and `healAllCost(profile)` return `{ full, price }` (rounded up, `price = ceil(full × (1 − discount))`). A level 1 squad brought home empty costs about 23 gold full, about 12 with the discount, about half a trail run.
- `healHero(profile, heroId)` and `healAll(profile)` refuse (profile unchanged) when gold is short or there's nothing to heal; otherwise charge `price` and clear the wounds.
- **The dishwashing** (`healInjured` → rename `washUpHeal`) now clears **every hero's wounds** for free, and keeps its "refill an empty squad" behaviour. `canWashUp` is true when any hero has wounds. Its text changes from "injured" to "wounded".
- **No washing up when you can pay.** `canWashUp` is also false when the guild can afford `healAllCost(profile).price`: the dishwashing is the broke guild's way out, not a coupon. The "Help in the kitchen" row stays visible, but tapping it doesn't open the kitchen: Odda stops the player with a short portrait card, one line picked at random (seeded) from a few in `src/content/story.ts`, such as:
  - *"I can hear your purse jingling from here. Put the apron down."*
  - *"Wash my plates with that much gold on you? Pay up, Captain, you're not that poor."*
  - *"Nice try. Coin first, suds when you're broke."*
  - *"Those hands are for swords. Your gold is for me."*

  Then the heal row glints once (`nav-glint`). Test: `canWashUp` false with enough gold, true when short.
- Tests: wounds carried from a won and a left run, a wiped squad knocked out, nothing recorded before Odda or on a story map, a knocked-out hero refused by `setSquad`, prices with and without the discount and the minimum, heal refused when broke, heal all, the dishwashing clearing everything, `startRun` starting at the carried HP.

### Screens

- **Tavern panel**, a new row at the top (after Odda): Odda's portrait in the slot, "Odda's care", the squad's state ("2 heroes wounded · 1 knocked out"), and a gold button **"Heal all · 12g"** with the full price **struck through** beside it ("~~23g~~"). Dimmed with a red price when gold is short. Hidden when nobody is wounded.
- **The roster and hero cards** show wounds: the HP bar at the carried HP, and a "Knocked out" tag at 0. A hero's sheet gets a small "Heal · 4g" button when wounded.
- **The squad screen** shows knocked-out heroes greyed with "Knocked out · heal at the inn", and doesn't let them in.
- **Set Out:** if the chosen squad has wounded heroes, the confirm line notes it ("Mercy goes in at 9 / 22 HP") without blocking.

### Effects

- Heal: the existing `heal` effect over each healed hero's card, staggered about 60 ms, and `guildFx.spend` over the button.
- Knocked out: no new effect.

## 6. Don'ts

- Don't build the Hunting Woods, provisions, timber, Tamsin, the ravine or the kitchen. Odda's food request is only told in a card.
- Don't change the caves, cemetery or mine, the loot rules, the shop's stock, the workshop or its tutorial (beyond what the bridge needs).
- Don't add a timer, bed or rest that makes a hero wait.
- Don't make healing free anywhere except the dishwashing.
- Don't put numbers or story text inline: content goes in `src/content/story.ts` and `src/content/heal.ts`.
- Don't mix emoji and words in one Text (see `AGENTS.md`).

## 7. Done means

Run the full Jest suite, `npm run typecheck` and `npx expo lint`. Then check on a device or simulator and list anything you couldn't check:

1. A new game shows "Who carries you out?". Picking three plays the escape cards, naming the heroes left behind.
2. The hall opens on a dark inn. The tavern reads "Boarded up", the shop is shuttered, and the sites do nothing. Set Out shows only the cellar.
3. The cellar fight plays the first-fight tutorial. Winning it shows the goblin card, and the trail appears with a glint. The cellar disappears from the list.
4. The trail has 5 rooms, no torch chip and no keys. The fork shows two previews. The camp has the raid leader and 2 runts. Wiping returns home with no injury and the trail can be retried.
5. Winning the trail plays Odda's three cards. The inn lights up, and the caves, tavern, shop and sites open as they do today.
6. After the next run, heroes come home with their wounds. The tavern shows "Heal all" with the struck-through full price, and healing charges the discounted price. A wiped squad comes home knocked out and can't be picked, until healed with gold or by washing up. With enough gold, tapping the kitchen gets one of Odda's teasing lines instead of the dishes.
7. The free recruit is offered after the first run following Odda's rescue.
8. The menu's "Replay the story so far" plays the seen cards. Nothing replays on its own after a restart.
9. An old save opens on the new-game screen.

Report back with what you built, the files touched, the test count, screenshots of the escape screen, each story card, the dark and lit inn, the trail's map and Set Out card, the tavern's healing row (with and without enough gold), a knocked-out hero on the squad screen, the portraits you picked and their source files, and anything you changed from this prompt and why.
