# Act I, part 2: the Hunting Woods, Tamsin and the workshop — implementation prompt

You are continuing the opening of **Pocket Mercenaries** (Expo ~58, React Native, TypeScript, Zustand, Reanimated 4, Jest). The design is `doc/design/early-game-progression.md` (read §1, §3.1b, §3.2, §3.3, §3.6, §5 and §6). Part 1 (`doc/design/act-one-part-1-prompt.md`) built the escape, the cellar, the Goblin Trail, Odda, story cards, the bridge and paid healing. **This part starts right after Odda asks for food**:

1. **The Hunting Woods**, the first repeatable zone: 6 to 8 rooms, torches, loot rooms, leaving early, and two new resources, **provisions** and **timber**.
2. **Odda's larder**: bring her 40 provisions. When the player hands them over, her **kitchen opens**: recruiting opens, and she can heal with **hot meals** (provisions instead of gold).
3. **The first recruits** before the kitchen: one free after the first woods run, then a paid wanderer every 30 explored rooms.
4. **Tamsin**, found in the woods at about 45% of the goal, cornered by wolves: the first **protect fight**. Saving him **unlocks the workshop**, which now costs gold and timber.

The Ravine, Marrow, the shop's story gate, the Night Watch and the caves' story gate come later: **the bridge keeps the caves and the shop open after Odda**, as part 1 left them.

## 0. Before you start

- Branch from part 1's branch (`act-one-1`) once it's merged or settled: `act-one-2`. Don't merge it. Ask before anything destructive in git.
- **Read part 1's code first**: names below (`profile.story`, `storyBridge`, `bridgeOpen`, `StoryCard`, `src/content/story.ts`, `src/content/heal.ts`, `healAllCost`, `wounds`, `kind`, `daylight`, `endRoom`, `endLoot`, `small` templates) follow part 1's prompt. If part 1 named or shaped something differently, follow the code and say so in your report.
- Don't start long-running processes. Don't hand-edit lockfiles. **Never modify** `../pocket-quartermaster` (copying assets out is fine). No new dependencies.
- **Saves:** before the first public build: bump `SAVE_VERSION` by one and **reset** older saves, as part 1 did. Test the step.
- Every number is a **placeholder to tune**, in `src/content/`, commented `PLACEHOLDER, tune`, never inline. Story text goes in `src/content/story.ts`.
- **Show, don't tell:** no tutorial text for the woods' mechanics. Portrait cards only for story beats, 1 to 3 lines each, never more than 3 in a row.

### Portraits (already picked, don't search)

Copy these from Pocket Quartermaster into `assets/images/portraits/` (nearest-neighbour, untouched), and use them as is:

| NPC | Source file | Copy to |
|---|---|---|
| **Tamsin**, the carpenter (bald, leather jacket, blue scarf) | `../pocket-quartermaster/assets/characters/monk/457.png` | `assets/images/portraits/tamsin.png` |

(For later parts, already chosen: Marrow `monk/459.png`, the reeve `porter/434.png`. Don't copy them now.)

## 1. Materials and loot

- Generalise the run's **ore** into **materials**: `run.loot.materials: Partial<Record<MaterialId, number>>` and `profile.materials: Record<MaterialId, number>` with `MaterialId = 'ore' | 'provisions' | 'timber'`. `LocationDef.ore` becomes `LocationDef.materials?: Partial<Record<MaterialId, { fight?: [n, n]; loot?: [n, n]; boss?: [n, n] }>>`; the mine keeps exactly its ore numbers. Keep the loot finds' kind generic (`{ kind: 'material', id, amount }`). Update the mine's tests rather than duplicating them.
- `src/content/materials.ts` gains **provisions** (icon: a haunch or a sack; reuse an existing icon from `assets/icons/` if one fits, otherwise draw a 16×16 one in the item icon style) and **timber** (a bundle of logs). Neither sells at the shop.
- A wipe loses the run's materials, like the rest of its loot (as ore today).
- The run summary and the loot screen list materials with their icons. The hall shows banked provisions and timber next to gold, but only once the player has ever banked some (no empty counters before the woods).

## 2. The Hunting Woods (`huntingWoods`)

- `kind: 'repeatable'` (add it to `LocationDef.kind`). Unlocked by `{ flag: 'oddaRescued' }`. It never disappears from the Set Out panel.
- **Templates:** 3 `small` templates in `src/content/templates/woods.ts`, **6 to 8 rooms** each (way in included), no locks, branching (at least one fork and one dead end each), the X room (old one-eye) at the far end from the way in. Extend part 1's small-template test bounds to allow 2 to 8 rooms.
- **Not daylight:** `torches: 6`. Darkness rises after the last torch as in the caves.
- **Room types** by weight (the location's own weights, not `mapRules.outerWeights`): fight 4, loot 2, `felledTree` 1, nothing 1. `felledTree` is a new room type: no fight, it gives timber (below). It shows on the map as a loot-like room with its own icon (a stump and an axe), and in the legend.
- **Threats:** `threatWeights: { beasts: 5, darkness: 2 }`, but only on half the rooms (`outerThreatChance` 0.5 as today). Most fights here are simple.
- **Enemies:** a new tier 1 pool, `forestEdge`, in `src/content/dungeons.ts` / `enemies.ts`: **reuse the mob definitions** of `wolfPup`, `greyWolf` (`wolfDen`), `thornPiglet`, `wildBoar` (`boarThicket`) and `giantRat` (`ratCellar`) at a **tier 1 strength** for this pool (new ids if the code needs one id per pool, e.g. `forestWolfPup`, with the same names and art). Tune the pool's strength factor with `scripts/pace` so a level 1 squad clears a full map with a little damage, like part 1's trail but harder. Say what factor you picked.
- **The X room: old one-eye** (`oldOneEye`, beast, about 40 HP and 6 damage before scaling, `fast`), alone or with a wolf pup, through part 1's `endRoom`. Beating it ends the run as **won**, like a boss.
- **Gold and XP:** lower than the caves: `rewards: { gold: { fight: [2, 5], loot: [5, 12], boss: [12, 18] } }`. A full clear pays about 25 to 35 gold.
- **Materials:**

  | | Provisions | Timber |
  |---|---|---|
  | Won fight | 1–2 | 0 |
  | Loot room | 2–3 | 1–2 |
  | Felled tree | 0 | 3 |
  | Old one-eye | 4 | 0 |

  A full clear gives about **11 to 13 provisions** and 3 to 6 timber.
- **Art:** an emblem and a vignette (a dark forest edge, a hunter's stand, a carcass hung from a branch) in the style of `doc/dungeons/source/art.js`. The floor tile is part 1's `map/forest_floor`. A `felledTree` room icon. A small map ambience if cheap (a leaf now and then, `ash` or `bile` palette, paused off screen).

## 3. Odda's larder (the food quest)

- `profile.story.quests.larder: { delivered: number; done: boolean }` (add a `quests` record next to `flags`).
- **Goal:** `storyRules.larderGoal = 40` provisions.
- The **tavern panel** gets a quest row under Odda's care: Odda's portrait, "Odda's larder", a bronze meter **"18 / 40 provisions"**, and a button **"Give 18 provisions"** that hands over everything banked (up to what's still needed). The meter fills with the delivered count. The same meter, smaller, shows on the woods' Set Out card.
- Delivering is an explicit tap, so provisions don't vanish silently.
- **At 40 delivered:** `done`, `story.flags.kitchenOpen` set, and Odda's cards:
  1. **Odda**: *"Now that's a larder. Smell that? The road will, too."*
  2. **Odda**: *"Travellers stop where there's hot food, and some of them carry swords. Go and have a look."*
- Then the frieze's inn chimney gets a second, thicker smoke plume (the kitchen), and the tavern's hiring row opens with the existing unlock glint.
- Tests: delivering partial and full amounts, never more than needed, `done` at exactly 40, the flag set once.

## 4. Recruits

### Before the kitchen

- **The first one:** the free recruit (part 1 fires it on the first run after Odda) now fires on the **first woods run banked**, won, left or wiped. Story card first: **(no speaker)** *"Someone followed you back from the woods: a sellsword who saw you fight and wants in."* Then today's free-recruit pick (1 of 3). It's the only free hero in the game.
- **Wanderers:** every `storyRules.wandererRooms = 30` explored rooms after the first recruit, **one** wanderer waits at the inn's door: a single recruit (`recruit()` from a seeded base class), hired for gold at `recruitCost(profile)`. If not hired, they're replaced by the next one 30 rooms later. The tavern panel shows them as one row ("A wanderer at the door") with their card and the hire button. A one-off glint on the inn the first time each one appears.
- **Roster cap** applies as today.
- Wanderers **stop** once the kitchen is open.

### After the kitchen

- The tavern's regular offer (today's `tavern.offer`, a fresh set after every run, paid) **opens only now**. **Turn the bridge off for hiring**: before the kitchen, there is no regular offer, even after Odda.
- Tests: the free recruit on the first woods run and not before, a wanderer at 30 rooms after it and replaced at 60, none after the kitchen, the regular offer absent before the kitchen and present after.

## 5. Hot meals

- Once the kitchen is open, the healing row offers a second button: **"Heal all · 4 provisions"**, priced by `healRules.provisionsPerHp` (about 0.05 per HP missing, at least 1, rounded up; no discount), next to the gold one. Heal one hero from the sheet with either.
- **Odda's teasing at the sink** (part 1: no washing up when you can afford the gold heal) now also counts provisions: the dishes open only when the guild can afford **neither**. Add one line to her pool: *"There's a larder full of food out back, and you want to scrub plates? Eat, Captain."* (used when it's the provisions that could pay).
- Tests: the provisions price, healing with provisions, `canWashUp` with gold only, provisions only, both and neither.

## 6. Tamsin

### The trigger

- When `quests.larder.delivered + profile.materials.provisions` (what the player has brought home in total, delivered or not) first reaches **18** (`storyRules.tamsinAt`, about 45% of the goal), set `story.flags.tamsinHeard`. Use what's been banked, not delivered, so a player who hoards still meets him.
- On the **next woods run** with `tamsinHeard` and not `tamsinRescued`, `generateMap` (or a step right after it, fed the story state) turns the room **furthest from the way in that isn't the X room** into **Tamsin's room**: a fight room with a fixed encounter. If the party wipes, leaves before reaching it, or loses the fight, it comes back on the next woods run.
- The **room preview** shows the wolves **and Tamsin** (his portrait, small, marked "Up a broken tree"), so the player knows someone's there and chooses to go.

### The protect fight

- Enemies: `greyWolf` × 2 and `wolfPup` × 1 from `forestEdge`.
- **Tamsin is on the hero side as an ally**: not a hero, not in the squad, not controllable. Add an `allies` list to the fight (or a flagged entry in the party, whichever the fight engine takes more cleanly; say which):
  - He has **20 HP** (`storyRules.tamsinHp`), no attack, no special, no consumable. He doesn't act and has no clock.
  - He stands **behind the back row**: drawn smaller beside the party, with his portrait and an HP bar.
  - **Enemies target him:** each enemy attack picks Tamsin with a weight of `storyRules.tamsinTargetWeight = 2` against each hero's usual weight, so he takes about a third of the hits early on.
  - Hero abilities that **heal an ally**, **taunt**, **guard** or **knock back** work on or for him exactly as for a hero (a taunt pulls the wolves off him; a heal or a potion's area heal tops him up). Single-target heals can target him. Check every special in `src/content/specials.ts` that touches allies and list in your report which ones work on him.
  - At 0 HP he's **knocked out** (lies down, greyed), not killed. The fight goes on.
- **Winning with Tamsin standing:** the full reward (the room's usual loot, plus **5 timber**). **With Tamsin knocked out:** the room's usual loot only. He's rescued either way.
- Determinism: the fight stays seeded and reproducible with the ally in it (extend the fight tests: same seed, same log).
- Test the targeting weight, a taunt drawing the wolves off him, a heal on him, and his knock-out not ending the fight.

### After the fight

- `story.flags.tamsinRescued`. Cards, on the loot screen or back at the map (say which reads better):
  1. **Tamsin**: *"Three hours up that tree. Three! I'm a carpenter, not a squirrel."*
  2. **Tamsin**: *"I owe you. That rubble west of the inn: bring me timber and a bit of coin, and I'll make you a workshop."*

## 7. The workshop, Tamsin's way

**Turn the bridge off for the workshop.**

- The west site's build row appears **only once Tamsin is rescued**. Before, the site panel reads "Rubble." with nothing to do (as part 1 does before Odda).
- The **build tutorial's trigger** becomes `tamsinRescued` (not gold). It starts the first time the hall gains focus after the rescue. Its three steps are the same, with Tamsin's portrait on each and his voice:
  1. *"Here's your spot, left of the inn."* (the frieze glides to the west site)
  2. *"Timber and coin, and I'll start."* (the build button glints)
  3. *"Keep exploring. I work faster when I'm not being watched."* (after building, or on Skip)
- **Cost:** `buildings.workshop.cost` becomes **`{ gold: 60, timber: 10 }`**. `startBuilding` checks and charges both. The site panel's button shows both prices, each in red when short ("60g · 10 timber").
- **Build time:** `buildRooms` **12** (was 15).
- Everything the workshop unlocks (renovations, shop upgrades, the mine's condition) is unchanged.
- Tests: building refused without Tamsin, refused short of gold or timber, charges both, done at 12 rooms and not 11.

## 8. Story state additions

```ts
flags: { ...part 1, tamsinHeard, tamsinRescued, kitchenOpen }
quests: { larder: { delivered: number; done: boolean } }
recruits: { firstOffered: boolean; wandererAt: number | null; wanderer: Recruit | null }
```

`storyBeat` gains `'woods'` (Odda rescued, larder not done) and `'kitchen'`. `storyBridge` keeps `afterOdda` for **the caves and the shop only**: hiring and the workshop are now gated by the story. Document the remaining bridge pieces in `src/content/story.ts` so part 3 knows what to turn off.

## 9. Pixel effects

Reuse baked effects where they fit, in the game's palettes, through `PixelFx` / `useFxQueue`, names in `src/content/fx.ts` (an `actOneFx` block). None replay after a restart; none play under reduced motion.

| Moment | Effect |
|---|---|
| Provisions delivered | `collect-burst` in `brass` over the meter, sized to the amount |
| Larder done | The renovation burst over the inn, and the new chimney plume |
| A felled tree's timber | `impacts/blunt-hit` small in `ash` on the room, then the material's pickup |
| Tamsin targeted | The usual hit, plus a short `hurt` on his bar |
| Tamsin knocked out | `enemy-down` in `ash`, small |
| A wanderer arrives | `nav-glint` over the inn, once |

## 10. Don'ts

- Don't build the Ravine, stone, Marrow, the Night Watch, or the reeve. Don't lock the caves or the shop (the bridge keeps them).
- Don't give anything else for free: the first recruit is the only free hero, the dishwashing the only free heal.
- Don't add a wait or a bed that benches a hero.
- Don't search for portraits: use the file in §0.
- Don't put numbers or story text inline. Don't mix emoji and words in one Text.

## 11. Done means

Run the full Jest suite, `npm run typecheck` and `npx expo lint`. Then check on a device or simulator and list anything you couldn't check:

1. After Odda, the Set Out panel shows the Hunting Woods. A run has 6 to 8 rooms, a torch chip at 6, loot rooms, a felled tree, and old one-eye at the far end. Leaving early banks what was found.
2. Provisions and timber show on the loot screen, the summary and the hall. A wipe loses them.
3. The tavern shows "Odda's larder · n / 40", and "Give n provisions" moves them across. There's no hiring row yet.
4. The first woods run home offers the free recruit with its card. 30 rooms later, a wanderer waits at the door for gold.
5. Around 18 provisions, the next woods run has Tamsin's room, with him in the preview. He takes hits, a taunt or heal protects him, and he can be knocked out without ending the fight. Winning gives his cards, and 5 timber if he stood.
6. Back home, the build tutorial runs in Tamsin's voice. The workshop costs 60 gold and 10 timber and finishes after 12 explored rooms.
7. At 40 provisions delivered, Odda's kitchen cards play. The inn gets a second plume, hiring opens, wanderers stop, and "Heal all · n provisions" appears.
8. With gold or provisions to pay, the kitchen sink gets one of Odda's teasing lines. With neither, the dishes open.
9. The caves and the shop still open after Odda, as part 1 left them.
10. An old save opens on the new-game screen.

Report back with what you built, the files touched, the test count, the forest pool's strength factor and a pace run of a level 1 squad through the woods, screenshots of the woods' Set Out card, a woods map, the felled tree, Tamsin's room preview and fight (standing and knocked out), his cards, the larder row, the wanderer row, the workshop's build row with both prices, and anything you changed from this prompt and why.
