# Act I, part 3: the Ravine, Marrow and the shop — implementation prompt

You are continuing the opening of **Pocket Mercenaries** (Expo ~58, React Native, TypeScript, Zustand, Reanimated 4, Jest). The design is `doc/design/early-game-progression.md` (read §1, §3.4, §3.5, §5, §6 and §7). Part 1 (`doc/design/act-one-part-1-prompt.md`) built the escape, the cellar, the Goblin Trail and Odda. Part 2 (`doc/design/act-one-part-2-prompt.md`, with its fixes in `doc/design/act-one-part-2-fixes-prompt.md`) built the Hunting Woods, Odda's larder, the first recruits, hot meals, Tamsin and the workshop. **This part starts with the cries for help in the woods**:

1. **The cries**: once the workshop is started or 30 provisions have been brought home, the next woods run hears someone shouting toward the ravine. The **Ravine** opens.
2. **The Ravine**, the second repeatable zone: 6 to 8 rooms, torches, a **locked side room** (Odda hands over a lockpick), **rockfall rooms** with the Traps threat, a brood mother at the bottom, and a new resource, **stone**.
3. **Marrow**, hidden in a random room of the first ravine run. The map doesn't mark him: his cries get louder as the party gets close. Freeing him **costs a torch**.
4. **The shop** opens with Marrow, at tier 0 as "Marrow's cart". It comes off the bridge.
5. **Stone joins the building costs**: the inn's renovations and the shop's upgrades.

The Night Watch, the reeve and the caves' story gate come in part 4: **the bridge keeps the caves open after Odda**, as parts 1 and 2 left them.

## 0. Before you start

- Branch from part 2's branch (`act-one-2`) once it and its fixes are merged or settled: `act-one-3`. Don't merge it. Ask before anything destructive in git.
- **Read part 2's code first**, including the fixes. Names below (`profile.story.flags`, `quests`, `storyBeat`, `storyBridge`, `bridgeOpen`, `storyRules`, `StoryCard`, `placeAllyRoom`, `LocationDef.kind`, `roomWeights`, `endRoom`, `materials`, `MaterialId`, `costLine`, `startBuilding`, `renovate`, `shopTiers`, `scripts/pace/woods.ts`) follow the code as of part 2. If something is named or shaped differently, follow the code and say so in your report.
- Don't start long-running processes. Don't hand-edit lockfiles. **Never modify** `../pocket-quartermaster` (copying assets out is fine). No new dependencies.
- **Saves:** before the first public build: bump `SAVE_VERSION` by one and **reset** older saves, as parts 1 and 2 did. Test the step.
- Every number is a **placeholder to tune**, in `src/content/`, commented `PLACEHOLDER, tune`, never inline. Story text goes in `src/content/story.ts`.
- **Skill cooldowns are being reworked** (`doc/design/skill-cooldowns-prompt.md`, not built yet). The ravine's strength factor and the brood mother's scale are tuned with today's fight engine and **will be re-tuned with the pace scripts after the cooldowns land**. Comment them `PLACEHOLDER, re-tune after cooldowns`, and keep the pace script easy to re-run.
- **Show, don't tell:** no tutorial text for the ravine's mechanics. One line under the map at most, the first time. Portrait cards only for story beats, 1 to 3 lines each, never more than 3 in a row.

### Portraits (already picked, don't search)

| NPC | Source file | Copy to |
|---|---|---|
| **Marrow**, the pedlar | `../pocket-quartermaster/assets/characters/monk/459.png` | `assets/images/portraits/marrow.png` |

Copy it nearest-neighbour, untouched. (The reeve, `porter/434.png`, is for part 4. Don't copy it now.)

## 1. Stone

- `MaterialId` gains **`'stone'`**. `src/content/materials.ts` gets its entry (icon: a rough grey block, or two stacked; reuse an icon from `assets/icons/` if one fits, otherwise draw a 16×16 one in the item icon style). It doesn't sell at the shop.
- A wipe loses the run's stone, like the other materials.
- The hall shows banked stone next to provisions and timber, only once the player has ever banked some.
- `LocationDef.materials` already takes per-source ranges. Add the two new sources this zone needs: **`rockfall`** and **`sideRoom`** (beside `fight`, `loot`, `boss` and `felledTree`). Keep the shape generic.

## 2. The cries for help

- **Trigger:** set `story.flags.ravineCalling` the first time **either** the workshop is started (`startBuilding('workshop')` succeeds) **or** `quests.larder.delivered + profile.materials.provisions` reaches **30** (`storyRules.criesAt`, about 75% of the goal). Same "brought home in total" rule as Tamsin, so a hoarder still hears them.
- On the **next woods run** with `ravineCalling` and not `ravineHeard`, after the party has explored **2 rooms** (`storyRules.criesAfterRooms = 2`; the way in doesn't count):
  - One line under the map, once: *"Someone is shouting, down toward the ravine."*
  - A **new exit marker** on the map's edge, beside the room the party is in: a small arrow and a rope icon, labelled "Toward the cries". Tapping it asks the usual leave-early confirm ("Follow the cries? You'll bank what you've found.") and ends the run as **left**.
  - `story.flags.ravineHeard` is set **when the line appears**, not when the marker is taken. The Ravine is on the Set Out panel from the next time the hall shows, whether the player follows the cries or finishes the woods. **It can't be missed:** a wipe after the line still sets the flag.
- If Tamsin's room and the cries land on the same run, both happen: the cries don't replace a room.
- Tests: the flag at 30 provisions brought home and not 29; the flag when the workshop is started below 30; the cries after 2 explored rooms; `ravineHeard` set even when the run is wiped or finished normally afterwards; the marker ends the run as left and banks the loot.

## 3. The Ravine (`ravine`)

- `kind: 'repeatable'`, unlocked by `{ flag: 'ravineHeard' }`. It never leaves the Set Out panel. Set Out lists it under the woods.
- **Odda's lockpick:** the first time the hall shows after `ravineHeard`, one story card, then **one lockpick** goes into the inventory (once, `story.flags.ravineLockpick`):
  - **Odda**: *"The ravine? Folk lose their footing down there, and their purses. Take this: my late husband's. Don't ask what he used it for."*
- **Templates:** 2 `small` templates in `src/content/templates/ravine.ts`, **6 to 8 rooms** each (way in included), drawn going down. Each has at least one fork, one dead end, the X room (the brood mother) at the far end, and exactly **one locked side room** behind a side door, off the main path, in the cave templates' door format (a door between two cells of one zone replaces their connection). The side door opens with **Cunning or a lockpick**, exactly like the caves' side doors. Extend the template tests to cover both.
- **Torches:** `torches: 6`, darkness after the last, as in the woods.
- **Room types** by weight (the location's own `roomWeights`): fight 4, loot 2, `rockfall` 2, nothing 1. **`rockfall`** is a new room type, like the woods' `felledTree`: no fight, it gives stone. It always carries the **Traps** threat (loose ledges): entering it with no hero who answers Traps costs what a Traps threat costs today. Its map icon is a pile of rocks under a crack, also in the legend.
- **The side room** is a loot room with its own, better table (below). It never holds Marrow.
- **Threats:** `threatWeights: { traps: 4, beasts: 3, darkness: 2 }` on half the rooms (`outerThreatChance` 0.5 as in the woods), plus the rockfall rooms' fixed Traps.
- **Enemies:** a new tier 1 pool, **`ravineDepths`**, in `src/content/enemies.ts` (and `dungeons.ts` if pools are listed there), **reusing the mob definitions** of `webling`, `burrowSpider`, `broodGuard` (`spiderBurrow`) and `cutpurse`, `smuggler` (`smugglersCove`, "wreckers" in the room preview's flavour line, same names and art). New ids if the code needs one id per pool (`ravineWebling`, …), as `forestEdge` did. Encounters mix spiders and wreckers but most rooms are one or the other.
- **Strength:** start the pool's factor at **5.0** (`D('ravineDepths', 5.0)`, about 10% over `forestEdge`'s 4.5). Tune it with a new `scripts/pace/ravine.ts` (`npm run pace:ravine -- <factor>`, modelled on `pace:woods`) so a **level 2 trio** clears a full map with some damage, a little harder than the woods. Say what factor you picked. `PLACEHOLDER, re-tune after cooldowns`.

### The X room: the brood mother

- A new mob, **`broodMother`**: beast and vermin, about **45 HP and 6 damage before scaling**, normal speed, no special. Art: a fat spider in the burrow spiders' style, one size up.
- `endRoom: { enemies: ['broodMother'], scale: …, also: { mob: 'ravineBurrowSpider', chance: 0.5 } }`. Beating it ends the run as **won**, like old one-eye.
- **Scaling, stated once:** a mob's final stats in this room are **its base HP and damage × the `ravineDepths` factor × `endRoom.scale`**. Nothing else multiplies them: no `mapRules.scales.miniBoss`, no boss scale, no zone weakening, no tier factor on top. (`run.ts` applies `room.scale` to the pooled stats; check that the brood mother goes through that path once and only once, and add a test that pins her final HP and damage to `base × factor × scale`.)
- Start `endRoom.scale` at **1.0**, then tune it with `pace:ravine` so that: her room (alone and with the spider) **costs more HP than any regular ravine room**, and a level 2 trio still **wins it at least 85%** of the time. Stay between 0.7 and 1.3; say what you picked. `PLACEHOLDER, re-tune after cooldowns`.
- Add a test, as for old one-eye: the brood mother's room has more total enemy HP than the strongest regular `ravineDepths` encounter.

### Rewards

- **Gold**, a bit above the woods: `rewards: { gold: { fight: [3, 6], loot: [6, 14], boss: [14, 20] } }`, plus the side room's gold below. A full clear pays about **30 to 40 gold**.
- **Stone:**

  | | Stone | Also |
  |---|---|---|
  | Won fight (wreckers in it) | 0–1 | |
  | Won fight (spiders only) | 0 | |
  | Loot room | 2–3 | |
  | Rockfall | 3 | |
  | Side room | 3–4 | 8–15 gold, one consumable from the cave's loot pool |
  | Brood mother | 3 | |

  A full clear with the side room gives about **8 to 11 stone**. If "fight with wreckers" is awkward to express in `materials`, put the 0–1 on every won fight and halve its chance; say which you did.
- **Art:** an emblem and a vignette (a narrow ravine, a rope bridge, a broken cart on a ledge) in the style of `doc/dungeons/source/art.js`. A floor tile, `map/ravine_rock`. The `rockfall` room icon. A small map ambience if cheap (a pebble falling now and then, `ash` palette, paused off screen).

## 4. Marrow

### Where he is

- On the **first ravine run** (`ravineHeard` and not `marrowRescued`), one room is **Marrow's room**, picked at map generation from the seeded RNG among the rooms that are **not** the way in, **not** the X room and **not** the locked side room, so he's always reachable without Cunning or a pick. Place it with a step like `placeAllyRoom` (`placeStoryRoom`, or generalise it; say which). His room has **no fight**; it replaces whatever the room would have been.
- **The map doesn't mark him.** No icon, no preview face. His room previews as an ordinary empty room until it's entered.
- **Hot and cold:** when the party enters a room, the line under the map reads by **graph distance** (in rooms, through open doors) to Marrow's room: **3 → "A faint cry, somewhere below."**, **2 → "The cries are closer."**, **1 → "Very close now. Someone's calling for help."**. Further than 3: nothing. The line updates on each move. Locked doors count as closed for the distance, so the hint never points through a door the player can't open yet. (Distances in `storyRules.marrowHints`.)
- If the party wipes, leaves or ends the run before finding him, he's in a new random room on the next ravine run (§5 of the design: rescues can't be missed).

### Freeing him

- Entering his room shows the cart and Marrow pinned under it (his portrait on a small card in the room view, no fight). One button: **"Free him · 1 torch"** (`storyRules.marrowTorchCost = 1`).
- Tapping it spends the torch (the torch chip ticks down, darkness rises if it was the last, as for any torch) and frees him.
- **No torch left:** the button reads **"Needs a torch"**, disabled, with one line: *"Too dark to shift the cart. Come back with light."* He's there again on the next ravine run (a new random room). Nothing else blocks the run.
- He's rescued as soon as he's freed, whatever happens to the rest of the run (wipe included).
- Tests: his room never on the way in, the X room or the side room across many seeds; the hint distances (3, 2, 1, none) on a fixed map; a locked door blocking the hint; freeing spends exactly one torch; no torch → not freed, and he comes back next run; a wipe after freeing keeps `marrowRescued`.

### His cards

`story.flags.marrowRescued`. Cards, right after freeing him (in the room view):

1. **Marrow**: *"Careful with that wheel, it's worth more than me. Well. About the same."*
2. **Marrow**: *"Keep the road safe and I'll set up by your inn. Fair prices. Fairish."*

Marrow is a **cheerful haggler** who prices everything, himself included. Keep his voice for later lines: quick, warm, always counting.

## 5. The shop, Marrow's way

**Turn the bridge off for the shop.**

- The shop opens **only once Marrow is rescued**: replace the `bridgeOpen` checks for the shop (`src/app/index.tsx`'s frieze tap and `shopOpen`, `src/app/shop.tsx`'s redirect) with `story.flags.marrowRescued`. Before, the frieze's shop site reads as today's closed state with no tap target.
- On the rescue: the shop starts at **tier 0** exactly as `shopTiers[0]` has it (3 healing potions, 1 lockpick, 1 random common piece), with its title changed to **"Marrow's cart"**. Its **restock clock starts at the rescue** (explored rooms counted from then, not from the start of the game). Roll the first stock at the rescue so the cart isn't empty on the first visit.
- The frieze's shop sprite is **Marrow's cart** (a small two-wheeled stall beside the inn) until the shop is upgraded to tier 1, then today's shop art. One-off glint on the cart the first time the hall shows after the rescue.
- The **shop's upgrades** still need the workshop, as today.
- Update `storyBridge`'s comment in `src/content/story.ts`: only the caves' gate is left on the bridge, for part 4.
- Tests: the shop closed before Marrow and open after; the first stock rolled at the rescue; the restock clock counting from the rescue.

## 6. Stone in building costs

Generalise costs to **gold plus any materials**: `{ gold: number } & Partial<Record<MaterialId, number>>` for buildings, renovations and shop tiers. One helper checks and charges a cost (`canAfford(profile, cost)`, `pay(profile, cost)`), used by `startBuilding`, `renovate` and the shop's upgrade. `costLine` lists every non-zero part ("80g · 10 stone"), each in red when short.

| What | Cost now | Cost in part 3 |
|---|---|---|
| Workshop | 60g · 10 timber | unchanged |
| Inn renovation 1, "Patch the roof" | 80g | **80g · 10 stone** |
| Inn renovation 2, "Raise an upper floor" | 250g | **250g · 20 timber · 30 stone** |
| Shop tier 1, "Stocked shelves" | 100g | **100g · 10 timber** |
| Shop tier 2, "An alchemist's corner" | 200g | **200g · 15 stone** |
| Later tiers and buildings | | unchanged for now |

All `PLACEHOLDER, tune`. Tests: each refused when short of any part, each charges every part, `costLine` with one, two and three parts.

## 7. Story state additions

```ts
flags: { ...parts 1 and 2, ravineCalling, ravineHeard, ravineLockpick, marrowRescued }
```

`storyBeat` gains **`'ravine'`** (ravine heard, Marrow not rescued). Keep `'kitchen'` working: the beats can overlap (the kitchen can open before or after Marrow), so `storyBeat` returns the earliest unfinished step; say how you ordered them. The Set Out panel order is: trail (until done), woods, ravine.

## 8. Pixel effects

Reuse baked effects where they fit, in the game's palettes, through `PixelFx` / `useFxQueue`, names in `src/content/fx.ts` (`actOneFx`). None replay after a restart; none play under reduced motion.

| Moment | Effect |
|---|---|
| The cries' line appears | `nav-glint` on the edge marker, once |
| A rockfall's stone | `impacts/blunt-hit` small in `ash` on the room, then the material's pickup |
| The hint line changes to "Very close" | a short `nav-glint` on the line |
| Marrow freed | the torch chip's spend, then `collect-burst` in `brass` on the cart |
| Odda's lockpick | the item's pickup on the inventory button |
| The shop opens | `nav-glint` over Marrow's cart, once |

## 9. Don'ts

- Don't build the Night Watch, the reeve, Act II's gate or the XP catch-up rule (§7 of the design: it gets its own prompt). Don't lock the caves (the bridge keeps them).
- Don't change the workshop's cost or build time.
- Don't give anything else for free: Odda's single lockpick is the only gift in this part.
- Don't mark Marrow on the map or in a preview.
- Don't stack any scale on the brood mother beyond `factor × endRoom.scale`.
- Don't search for portraits: use the file in §0.
- Don't put numbers or story text inline. Don't mix emoji and words in one Text.

## 10. Done means

Run the full Jest suite, `npm run typecheck` and `npx expo lint`. Then check on a device or simulator and list anything you couldn't check:

1. Starting the workshop (or bringing home 30 provisions) makes the next woods run play the cries after 2 rooms, with the edge marker. Taking it ends the run as left; ignoring it still opens the Ravine.
2. Back home, Odda's card plays and a lockpick lands in the inventory. The Set Out panel shows the Ravine under the woods.
3. A ravine run has 6 to 8 rooms, 6 torches, a locked side room that opens with Cunning or the pick, rockfall rooms with Traps, and the brood mother at the bottom.
4. Stone shows on the loot screen, the summary and the hall. A wipe loses it.
5. On the first run, the line under the map goes "faint", "closer", "very close" as the party nears an unmarked room. Marrow is there, and freeing him spends a torch. With no torch, he can't be freed and turns up again next run.
6. His two cards play. Back home, Marrow's cart stands by the inn, glints once, and the shop opens at tier 0 as "Marrow's cart", stocked.
7. The shop is closed before Marrow, and the caves still open after Odda.
8. The inn's renovations and the shop's upgrades show and charge their stone and timber.
9. An old save opens on the new-game screen.

Report back with what you built, the files touched, the test count, the `ravineDepths` factor and the brood mother's `endRoom.scale` you picked (both marked to re-tune after cooldowns), a `pace:ravine` run of a level 2 trio (regular rooms and the brood mother's room, alone and with the spider), screenshots of the cries line and marker, Odda's lockpick card, the Ravine's Set Out card, a ravine map, a rockfall room, the locked side room, each hint line, Marrow's room before and after freeing, his cards, the cart on the frieze, the shop at tier 0, and the renovation and shop upgrade rows with their new prices, and anything you changed from this prompt and why.
