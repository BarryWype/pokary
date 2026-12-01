# Two new dungeons, the Old Cemetery and the Collapsed Mine: implementation prompt

You are adding two locations to **Pocket Mercenaries** (Expo ~58, React Native, TypeScript, Zustand, Reanimated 4, Jest), next to the only one today, the Gnawing Caves. The design, with the why behind each rule, is `doc/design/new-dungeons.md`: read it first. In short:

1. **The Old Cemetery** (tier 1): undead get back up once unless finished by fire, a Faith hero or Holy water; out of torches, Holy rises instead of Darkness; a new boss, the Hollow Sexton, tolls a bell that raises every mound.
2. **The Collapsed Mine** (tier 2, harder): rubble doors that cost torches to dig through, cave-in traps that eat a torch, kobold sappers whose telegraphed Lit charges hit the whole party (and blow up their own side if they're downed mid-fuse), armoured constructs, two new bosses, and iron ore as a new material.
3. **Unlocks** in the Set Out panel, **new art** in the worn bronze pixel style, and **pixelfx** for the new moments.

Keep everything not named here working, the Gnawing Caves unchanged, and the tests green.

## 0. Before you start

- Work on a new branch from `main`: `new-dungeons`. Don't merge it. Ask before anything destructive in git.
- Don't start long-running processes. Don't hand-edit lockfiles. Never touch `../pocket-quartermaster`. No new dependencies.
- Follow `AGENTS.md`: rules pure and tested in `src/game/`, every number in `src/content/` (mark new ones `PLACEHOLDER, tune`), fights deterministic (combat draws only from the fight's seed streams; a new rule never draws from the specials stream).
- **Saves:** bump `SAVE_VERSION` from 6 to **7** and **migrate** (don't reset): the 6 → 7 step adds `cleared: {}` and `materials: { ore: 0 }` to the profile. Test it with a v6 save.
- Do it in the stages of §8, one commit each, so each stage can be played.

### What exists today (checked on `main` at d5c790a)

- **Locations:** `src/content/locations.ts`: `LocationDef { id, name, emoji, tier, templates, pools, threatWeights }`, one entry (`cave`), plus `mapRules`, `runRules` (12 torches, `darknessPerRoom`, 2 keys) and `lootRules`. Templates in `src/content/templates/cave.ts` (format explained at the top of that file).
- **Pools:** `src/content/dungeons.ts`: PQ's dungeons kept as enemy pools (`encounterPool([weak, normal, tough], trap, extras)`); `generateMap` (`src/game/dungeon/generate.ts`) draws fights from the pools' encounters, the boss from one pool and the gatekeeper and wing guards (the "rival") from the other.
- **Enemies:** `src/content/enemies.ts`: `mob()` and `boss()` scaled by `strength(tier, factor)`; per-pool factors in `S` (fitted ones come from `difficultyFactors.ts` through `D(id, fallback)`). Natural armour by tag (`construct`, `carapace`) or by name (`enemyArmourRules.names`). Clock archetypes, `isBigHit`, `windUpNameOf`, `bossClockRules.roar` (a boss event at an HP threshold: a good model for §2.3 and §3.3). The `oldGraveyard` pool and its mobs (`restlessBones`, `graveRobber`, `ghoul`, boss `graveLord`) and `rockGolem` (`ogreQuarry`, tier 2) already exist.
- **The run:** `src/game/dungeon/run.ts`: `startRun`, `enterRoom` (burns a torch, or raises Darkness with none left), `roomThreats` (adds the Darkness raised), `sprung` (trap wounds), `passable` / `lockedDoor` / `openings` / `openDoor` (side and boss locks), `resolveFight`. Types in `types.ts` (`DoorLock = 'side' | 'boss'`).
- **Fights:** `src/game/fight/fight.ts` wraps `src/game/expeditions/simulate.ts` (clock and round modes). Enemy state (`EnemyState`, around line 325) has `windUp` / `windUpName`; the Holy threat's undead HP is applied at line ~819; knockback delays a wind-up (~1541); the boss sweep is in `targetPool` (~1586); the Firebomb and oils are around 1874–1903; the roar is around 2059. Element of a hero's hit: infusion or class (`infusionRules`).
- **Families:** `src/content/families.ts`: Faith answers Holy; Breaker answers Armoured; Cunning answers Traps. `familyCount` in `src/game/threats/score.ts`.
- **Loot:** `src/game/dungeon/loot.ts` (`gearPiece` already uses the location's tier).
- **Profile:** `src/game/profile.ts` (`bankRun`), `buildings.workshop` and `hasWorkshop` (`src/game/village/build.ts`), the shop (`src/game/village/shop.ts`, `shopPrices` in `src/content/shop.ts`).
- **Set Out:** `src/components/village/SetOutPanel.tsx` lists `locations` with an emoji `GameIcon`.
- **Map screen:** `src/app/run/map.tsx`: background tile `mapArt.stone` (`src/content/ui.ts`, a 32×32 PNG at `assets/images/map/stone.png`), `mapArt.padlock` on locked doors, the locked-door sheet with "Open: Cunning" / "Lockpick", the legend (`line(...)` list).
- **Art sources:** `doc/guild-hall/source/art.js` (palette `C`, helpers `R`, `roof`, `windowLit`…) and `doc/guild-hall/source/export-village.mjs` (rects → PNG at 2/4/6 px per wu, nearest neighbour, via `node_modules/pixelfx/tools/lib/png.mjs`).
- **pixelfx:** `src/content/fx.ts` (`fxPalettes`, `fxEffects`, blocks like `mapFx`, `fightFx`), `npm run fx:bake`, played with `PixelFx` / `useFxQueue`. Catalogue: `node_modules/pixelfx/docs/CATALOG.md`.

## 1. Content (`src/content/`)

### 1.1 Locations

Extend `LocationDef`:

```ts
export type LocationDef = {
  id: string;
  name: string;
  emoji: string;
  tier: number;
  templates: MapTemplate[];
  pools: string[];
  threatWeights: Partial<Record<ThreatId, number>>;
  /** One line for the Set Out card on what to bring. */
  advice: string;
  /** What opens it (§4). */
  unlock: { clearedLocation?: string; building?: BuildingId } | null;
  /** Torches the run starts with; runRules.torches when absent. */
  torches?: number;
  /** The threat that rises with each room entered after the last torch; 'darkness' when absent. */
  exhaustThreat?: ThreatId;
  /** Undead that rise again (§2). */
  restless?: RestlessRules;
  /** Rubble doors and cave-in traps (§3). */
  caveIns?: { rubbleTorches: number; rubbleTorchesBreaker: number; trapTorches: number };
  /** Gold and XP by room type, when they differ from lootRules (§5). */
  rewards?: { gold?: Partial<Record<string, [number, number]>>; xp?: Partial<Record<string, number>> };
  /** Consumables only this location drops, added to lootRules.consumables. */
  extraConsumables?: { itemId: string; weight: number }[];
  /** A material banked from this location's rooms (§5). */
  ore?: { fight: [number, number]; loot: [number, number]; boss: [number, number] };
  art: { floor: ImageSourcePropType; emblem: ImageSourcePropType; vignette: ImageSourcePropType };
};

export type RestlessRules = {
  /** Enemies with this tag rise, unless they also carry one of `except`. */
  tag: Tag; except: Tag[];
  /** Seconds a mound waits (clock mode); round mode waits one round. */
  delaySeconds: number;
  /** HP share it rises with. */
  hpShare: number;
  /** Times each enemy can rise. */
  times: number;
};
```

The entries (the cave gets `advice`, `unlock: null` and its art; nothing else changes for it):

```ts
{
  id: 'cemetery', name: 'The Old Cemetery', emoji: '🪦', tier: 1,
  templates: cemeteryTemplates,
  pools: ['oldGraveyard', 'chapelCrypt'],
  threatWeights: { holy: 6, darkness: 3, traps: 2, beasts: 1 },
  advice: 'Bring fire or faith: the dead get back up.',
  unlock: { clearedLocation: 'cave' },
  exhaustThreat: 'holy',
  restless: { tag: 'undead', except: ['spirit'], delaySeconds: 5, hpShare: 0.4, times: 1 },
  extraConsumables: [{ itemId: 'holyWater', weight: 2 }],
},
{
  id: 'mine', name: 'The Collapsed Mine', emoji: '⛏️', tier: 2,
  templates: mineTemplates,
  pools: ['koboldDiggings', 'deepWorkings'],
  threatWeights: { armoured: 5, darkness: 4, traps: 4, beasts: 1 },
  advice: 'Bring hammers and keep the torches: the tunnels give way.',
  unlock: { clearedLocation: 'cave', building: 'workshop' },
  torches: 10,
  caveIns: { rubbleTorches: 2, rubbleTorchesBreaker: 1, trapTorches: 1 },
  rewards: { gold: { fight: [5, 12], loot: [12, 28], boss: [45, 70] }, xp: { fight: 18, boss: 120 } },
  ore: { fight: [0, 1], loot: [1, 3], boss: [3, 5] },
},
```

### 1.2 Pools (`dungeons.ts`) and enemies (`enemies.ts`)

Add the strengths (hand-tuned fallbacks, like `banditStockade`; tune them in §7):

```ts
chapelCrypt: strength(1, D('chapelCrypt', 2.3)),
koboldDiggings: strength(2, D('koboldDiggings', 3.5)),
deepWorkings: strength(2, D('deepWorkings', 3.4)),
```

Mobs and bosses (stats are tier 1 bases, as everywhere in that file):

```ts
// Tier 1: the chapel crypt
mob('corpseCrow', 'corpse crow', S.chapelCrypt, 8, 3, ['bird', 'beast'], undefined, 'fast'),
mob('mourningWisp', 'mourning wisp', S.chapelCrypt, 12, 4, ['spirit', 'undead'], undefined, 'normal', 'magic'),
mob('chapelWarden', 'chapel warden', S.chapelCrypt, 18, 5, ['undead'], undefined, 'slow'),
boss('hollowSexton', 'hollow sexton', S.chapelCrypt, 50, 6, ['undead', 'caster'], undefined, undefined, 'normal', 'magic'),
// Tier 2: the kobold diggings
mob('koboldDigger', 'kobold digger', S.koboldDiggings, 8, 3, ['goblinoid'], undefined, 'fast'),
mob('koboldSapper', 'kobold sapper', S.koboldDiggings, 12, 4, ['goblinoid']),   // + blast, below
mob('oreBeetle', 'ore beetle', S.koboldDiggings, 16, 4, ['carapace', 'beast'], undefined, 'slow'),
boss('koboldBlastmaster', 'kobold blastmaster', S.koboldDiggings, 55, 7, ['goblinoid'], 'sweep'),
// Tier 2: the deep workings
mob('shaftCrawler', 'shaft crawler', S.deepWorkings, 8, 3, ['vermin', 'beast'], undefined, 'fast'),
mob('oreGolem', 'ore golem', S.deepWorkings, 16, 5, ['construct'], undefined, 'slow'),
boss('oldEngine', 'the old engine', S.deepWorkings, 75, 8, ['construct'], 'enrage', undefined, 'slow'),
```

- Add `'chapel warden'` to `enemyArmourRules.names`.
- **Blast:** add an optional `blast?: { share: number; ownShare: number }` to `MobDef` (`src/game/types.ts`) and set `{ share: 0.6, ownShare: 1 }` on `koboldSapper` (after `mob()` returns, or with a small helper). Keep the numbers in a `blastRules` const in `enemies.ts`.
- **Boss events:** add `bossEventRules` next to `bossClockRules`, the data for §2.3 and §3.3:

```ts
export const bossEventRules = {
  hollowSexton: { kind: 'toll', atHpShares: [0.66, 0.33], name: 'Toll', summon: 'restlessBones', summonBelowAllies: 2, maxSummons: 2 },
  koboldBlastmaster: { kind: 'lightFuses', atHpShares: [0.5], summon: 'koboldSapper', maxSummons: 1 },
} as const;
```

Pools, with `encounterPool` and the existing obstacles:

```ts
const chapelCrypt: DungeonDef = { id: 'chapelCrypt', name: 'Chapel Crypt', emoji: '⛪', tier: 1, encounterCount: [4, 5],
  encounters: encounterPool(['corpseCrow', 'mourningWisp', 'chapelWarden'], { name: 'open grave' }),
  boss: bossById.hollowSexton, gold: [6, 14], xp: 34 };
const koboldDiggings: DungeonDef = { id: 'koboldDiggings', name: 'Kobold Diggings', emoji: '🧨', tier: 2, encounterCount: [4, 5],
  encounters: encounterPool(['koboldDigger', 'koboldSapper', 'oreBeetle'], { name: 'tripwire charge' }, [obstacle('rubble', 'fallen shoring', 3)]),
  boss: bossById.koboldBlastmaster, gold: [10, 22], xp: 55 };
const deepWorkings: DungeonDef = { id: 'deepWorkings', name: 'Deep Workings', emoji: '⚙️', tier: 2, encounterCount: [4, 5],
  encounters: encounterPool(['shaftCrawler', 'oreGolem', 'rockGolem'], { name: 'loose ceiling' }, [obstacle('rubble', 'collapsed gallery', 3)]),
  boss: bossById.oldEngine, gold: [10, 22], xp: 55 };
```

Add their `dungeonThreats` entries in `threats.ts` (copy the location weights) so anything reading that table doesn't break. Check that nothing (`simulate` tests, `sim:fit`, the PQ fixture `__fixtures__/pq-runs.json`) assumes the dungeon list is PQ's alone; if it does, keep the new pools out of those paths and say so.

### 1.3 Templates

`src/content/templates/cemetery.ts` (format and conventions as in `cave.ts`):

```ts
export const cemeteryTemplates: MapTemplate[] = [
  { id: 'cemetery-1', rows: [
      'aAXBb',
      'a.D.b',
      'aoGob',
      'ooooo',
      'Cc.oo',
      '.oSo.',
    ], doors: [
      { a: [2, 3], b: [2, 2] }, { a: [2, 2], b: [2, 1] }, { a: [2, 1], b: [2, 0], lock: 'boss' },
      { a: [1, 2], b: [0, 2] }, { a: [3, 2], b: [4, 2] }, { a: [1, 3], b: [1, 4] },
      { a: [2, 5], b: [1, 5], lock: 'side' },
    ] },
  { id: 'cemetery-2', rows: [
      '.BXA.',
      '.bDa.',
      'CbGao',
      'c.o.o',
      'coooo',
      '.oS..',
    ], doors: [
      { a: [2, 3], b: [2, 2] }, { a: [2, 2], b: [2, 1] }, { a: [2, 1], b: [2, 0], lock: 'boss' },
      { a: [2, 2], b: [1, 2] }, { a: [2, 2], b: [3, 2] }, { a: [1, 4], b: [0, 4] },
      { a: [4, 3], b: [4, 2], lock: 'side' },
    ] },
  { id: 'cemetery-3', rows: [
      'BbXaA',
      '.bDa.',
      '..G..',
      'Ccooo',
      '.o.o.',
      'ooSoo',
    ], doors: [
      { a: [2, 3], b: [2, 2] }, { a: [2, 2], b: [2, 1] }, { a: [2, 1], b: [2, 0], lock: 'boss' },
      { a: [2, 1], b: [1, 1] }, { a: [2, 1], b: [3, 1] }, { a: [2, 3], b: [1, 3] },
      { a: [1, 5], b: [0, 5], lock: 'side' },
    ] },
];
```

`src/content/templates/mine.ts`, **way in at the top, boss at the bottom**, with the new `rubble` lock:

```ts
export const mineTemplates: MapTemplate[] = [
  { id: 'mine-1', rows: [
      '.oSob',
      'oo.oB',
      'aoooc',
      'a.G.c',
      'a.D.c',
      'A.X.C',
    ], doors: [
      { a: [2, 2], b: [2, 3] }, { a: [2, 3], b: [2, 4] }, { a: [2, 4], b: [2, 5], lock: 'boss' },
      { a: [1, 2], b: [0, 2] }, { a: [3, 2], b: [4, 2] },
      { a: [3, 0], b: [4, 0], lock: 'rubble' },   // the short wing B
      { a: [3, 1], b: [3, 2], lock: 'rubble' },   // a shortcut down the right side
      { a: [1, 1], b: [0, 1], lock: 'side' },
    ] },
  { id: 'mine-2', rows: [
      'CcSoo',
      '.oo..',
      'aoooo',
      'a.G.b',
      'a.D.b',
      'A.X.B',
    ], doors: [
      { a: [2, 2], b: [2, 3] }, { a: [2, 3], b: [2, 4] }, { a: [2, 4], b: [2, 5], lock: 'boss' },
      { a: [1, 2], b: [0, 2] }, { a: [4, 2], b: [4, 3] },
      { a: [2, 0], b: [1, 0], lock: 'rubble' },   // wing C, right by the way in
      { a: [2, 1], b: [2, 2], lock: 'rubble' },   // the straight shaft down
      { a: [3, 0], b: [4, 0], lock: 'side' },
    ] },
];
```

These pass a reachability check I ran on the drafts; still **add a test** that, for every template of every location, mirrored or not: every room is reachable from the way in when all locks are open; **with every `rubble` and `side` door closed, at least `keysForBoss` wing ends and the boss door are still reachable** (rubble is never required); each side lock leads to exactly one room; there's exactly one `S`, `G`, `D`, `X`. Fix a template if the test disagrees, and say so. If the map view assumes the way in is at the bottom (scroll, centring, the party strip), make it work for a top entrance rather than flipping the mine.

### 1.4 Items

- `holyWater` in `items.ts`: `{ id: 'holyWater', name: 'Holy water', emoji: '💧', icon: require('../../assets/icons/rpg/potion-blue-bulb.png'), description: 'Consecrates the fight: the fallen stay down, and the undead are scalded.', slot: 'consumable', elixir: { kind: 'consecrate', damage: elixirs.firebombDamage } }`. Add the `consecrate` elixir kind to `types.ts`. Shop sell/buy price in `shopPrices` like the Firebomb (it's not added to any shop stock).
- The material **iron ore**: a `materials` const in a new `src/content/materials.ts`: `{ ore: { name: 'Iron ore', emoji: '🪨', icon: <new art, §6>, sellPrice: 4 } }`.

## 2. The restless dead (pure rules, `src/game/`)

### 2.1 Getting the rules to the fight

`RoomFight` (`src/game/fight/fight.ts`) gains `restless?: RestlessRules`, and `roomFight()` in `run.ts` passes `location.restless`. The PQ path (`simulateRun`) passes nothing, so its results don't move: the regression tests must stay green unchanged.

### 2.2 In the fight (`simulate.ts`)

- `EnemyState` gains `mound: number | null` (seconds left, or rounds in round mode, before it rises) and `rose: number` (times risen).
- When a restless-eligible enemy (has `tag`, none of `except`) drops to 0 HP and `rose < times`, and it isn't **finished**, set `mound` instead of letting it count as gone. A finished one is gone as today. **Finished** when:
  - the killing hit's element is `fire` (an infused weapon, an innate fire class, a Firebomb), or
  - the hero who struck it carries the Faith family tag, or
  - the fight is consecrated (Holy water used, §2.3).
  Hits from summons, poison ticks and reflects: finished only if the fight is consecrated. Keep that decision in one small pure function, `isFinished(hit, fight)`, and test it.
- A mound is not a target, deals nothing and isn't counted as standing. Its timer runs on the clock (round mode: it rises at the start of the next round). When it reaches 0: `hp = round(maxHp × hpShare)`, `rose += 1`, `mound = null`, `gauge = 0`, and a log event `{ kind: 'rise'; enemy }`.
- **Win check:** the party wins only when no enemy stands **and no mound is waiting**. Heroes with nothing to hit hold their gauge full; they don't waste actions.
- Tally: a kill credits the hero who finished it for good, and a "risen" kill (one that later rose) counts half. Keep it simple and say what you chose.
- Log events for the screen: `undeadDown` (will rise, with its delay), `rise`, `finished` (`'fire' | 'faith' | 'consecrated'`).

### 2.3 Holy water

`consecrate` elixir: like the Firebomb's code path, hits every enemy with the `undead` or `spirit` tag for the same damage, and sets `consecrated = true` for the rest of the fight: every waiting mound is finished at once (each gets a `finished: 'consecrated'` event).

### 2.4 The Hollow Sexton's toll

Generalise the roar (`bossClockRules.roar`) into a small boss-event step read from `bossEventRules`:
- At each `atHpShares` threshold, the first time it's crossed, start a wind-up named `Toll` (the usual `windUpSeconds`; knockback delays it, as for any wind-up). It deals no damage.
- When it lands: every waiting mound rises at once (event `rise` each); then, if fewer than `summonBelowAllies` other enemies stand and fewer than `maxSummons` have been summoned, add a `restlessBones` scaled like the room's enemies. Event `toll`.
- In round mode, the toll lands at the start of the next round.

Tests (in `src/game/expeditions/` or a new `restless.test.ts`): an undead not finished goes to a mound and rises at the right time with 40% HP; it rises only once; fire, a Faith hero and Holy water each finish it; a spirit never rises; the fight isn't won while a mound waits; no `restless` on the room → no change (the caves and `simulateRun` unchanged); the toll raises every mound and summons at most 2; determinism: the same seed and inputs give the same log.

## 3. The mine's rules

### 3.1 Rubble doors (`run.ts`, `types.ts`)

- `DoorLock = 'side' | 'boss' | 'rubble'`. `passable`: a rubble door once its id is in `run.opened`.
- `rubbleCost(run, roster, door)`: `caveIns.rubbleTorchesBreaker` if any standing hero of the squad carries the Breaker family tag, else `caveIns.rubbleTorches`.
- `digThrough(run, roster, door): RunState`: refuses if not a closed rubble door; otherwise takes the cost from `torches`; any part of the cost the torches can't pay raises `darkness` by that much instead; adds the door to `opened`.
- `lockedDoor` already returns it (it's a lock); `openings` stays side-only.
- Tests: the cost with and without a Breaker, digging with too few torches raises the dark by the rest, a dug door is passable, dig twice does nothing, the Breaker who's out (knocked out on the run) doesn't count.

### 3.2 Cave-in traps

In `sprung`, when the location has `caveIns` and the Traps threat isn't answered (`trapWounds` penalty above 0), also burn `trapTorches` torches (or raise the dark by the rest, as above). Test it, and that an answered trap costs nothing.

### 3.3 Sappers (`simulate.ts`, `enemies.ts`)

- `isBigHit(def)` is true for a mob with `blast`, and `windUpNameOf` returns `'Lit charge'`.
- When a blast lands, it hits **every standing hero** for `blast.share` of its damage (reuse the sweep's path, front-row rules don't apply: it's thrown).
- **Downed mid-fuse:** if a blast mob drops to 0 HP while its `windUp` is running, the charge goes off on its own side: every other standing enemy takes `blast.ownShare × its damage` (no crit, through the enemies' armour like a Power hit; credit it to the hero who downed it in the tally). Event `selfBlast`.
- **The Blastmaster lights every fuse** (`bossEventRules.koboldBlastmaster`): at 50%, every standing blast mob starts its wind-up at once; if none stands, summon one `koboldSapper` (once). Event `lightFuses`.
- Tests: a sapper's hit is a wind-up that hits the whole party; a knockback delays it; downed mid-fuse it hurts its allies and not the party; the Blastmaster's event at 50%, once.

### 3.4 Torches and the dark per location

- `startRun` uses `location.torches ?? runRules.torches`. The map's torch chip and the summary read the run's starting torches, not `runRules.torches` (check `map.tsx` and `summary.tsx`, and `SetOutPanel`'s "12 torches").
- `roomThreats` raises `location.exhaustThreat ?? 'darkness'` instead of always Darkness. The run field stays `darkness` (rename it only if it's cheap; it's saved run state, so a rename needs the run's version handled too).

## 4. Unlocks and the profile

- `Profile` gains `cleared: Record<string, number>` (bosses beaten per location id) and `materials: { ore: number }`. Save v7 migration (§0).
- `RunLoot` gains `ore: number`. `bankRun`: if `won`, `cleared[run.map.locationId] += 1`; if kept, `materials.ore += run.loot.ore`.
- `isUnlocked(profile, location)` in a new `src/game/locations.ts`: `unlock` null → true; otherwise every condition set must hold (`cleared[clearedLocation] > 0`, `hasWorkshop` for `building: 'workshop'`). And `newlyUnlocked(profile)`: unlocked ids not yet in `profile.seenUnlocks` (add this list too, in the same migration) so the glint plays once; `markUnlocksSeen`.
- Store: `startRun` refuses a locked location (the `/squad` route can be reached with any `location` param).
- The shop buys ore: a "Sell" action for materials, `sellOre(profile, count)` at `materials.ore.sellPrice`. One button on the shop panel, under the stock, only when the guild has ore.
- Tests: unlock conditions (each alone and together), cleared counts only on a won run, ore banked on kept runs and lost on a wipe, the migration, selling ore.

## 5. Loot

- `fightLoot`, `lootRoom`, `bossLoot` take the location (or its rewards) and use `location.rewards` over `lootRules` where set.
- The consumable pool for a room is `lootRules.consumables` (filtered by tier as today) plus `location.extraConsumables`.
- Ore: a won fight, a loot room and the boss roll `location.ore` ranges; add an `{ kind: 'ore'; amount }` reward (the loot sheet and the summary show it with its icon).
- Tests: the cemetery can drop Holy water and the caves can't; the mine's gold ranges; ore rolls only in the mine; gear tier 2 in the mine.

## 6. Screens and art

### 6.1 Screens

- **Set Out panel:** every location as a card, in `locations` order, each topped by its vignette (full card width, nearest-neighbour, its height from the art's ratio), then the emblem and name, "Tier 2 · harder" for the mine, the advice line, the threats (as today) and the foes. Locked: the card dimmed (as the tavern's locked renovation row), a padlock, the condition ("Beat the Gnawing Caves' boss" / "…and build the workshop", ticking off the parts already met), and no "Choose the squad" button. Newly unlocked: a one-off glint (§7).
- **Map:** the panel's tiled background is `location.art.floor`. A rubble door shows `mapArt.rubble` where a padlock would be. Tapping a room behind rubble opens the door sheet with "Dig through" and its cost ("2 torches", or "1 torch: Breaker"), and a warning line when the torches can't cover it ("The dark will deepen by 1"). Add the rubble line to the legend. The cemetery's dark rising shows the Holy threat's icon on the warning, not Darkness.
- **Fight:** a mound replaces the enemy's token with the grave-mound sprite and a thin countdown ring; when it rises, the token comes back with its HP bar at 40%. The ticker shows "rises", "burned", "laid to rest", "Toll", "Lit charge", "the charge blows up its own line". The sapper's wind-up uses the existing wind-up display with its own name.
- **Loot sheet, summary, inventory:** ore with its icon and count; inventory shows materials in their own small row (it's not a consumable).

### 6.2 Art (new, in the worn bronze pixel style)

Draw everything new: **don't recolour or reuse** existing sprites for these. Match the village and map art: whole pixels, flat colours from the `C` palette in `doc/guild-hall/source/art.js` (add a colour only if nothing fits, and say so), no anti-aliasing, no outlines the village doesn't have, lit only by warm lanterns and windows.

- **Source:** `doc/dungeons/source/art.js`, with the same helpers (import or copy `R` and friends from the guild-hall source; say which), and an export script beside it modelled on `doc/guild-hall/source/export-village.mjs` (rects → PNG at 1×/2×/3×, nearest-neighbour, transparent where it should be). Don't re-export or touch any existing PNG.
- **Floor tiles** `assets/images/map/grave_soil.png` and `mine_rock.png` (+ `@2x`, `@3x`), 32×32 like `stone.png`, **seamless** (check by tiling 3×3): grave soil is dark peat with root threads, stone chips and a rare tuft in a muted green; mine rock is dark rock with iron-red and brass ore flecks and the odd plank splinter. Keep them as quiet as `stone.png` so the rooms on top stay readable.
- **Rubble marker** `assets/images/map/rubble.png` (+ densities), the padlock's size: a heap of stones under a broken beam, bronze-lit edges.
- **Vignettes** `assets/images/locations/{cave,cemetery,mine}_vignette.png`, 160×48 wu at 2 px per wu (+ `@2x`, `@3x`), frieze-style night scenes on the frieze's sky colour: the cemetery's lych-gate, crooked headstones, a roofless chapel with a bell tower and one lit lantern; the mine's pit-head frame, rails with a tipped cart, fallen timbers, a lantern on a post; the caves' fanged cave mouth with a torch, so the three cards match.
- **Emblems** `assets/images/locations/{cave,cemetery,mine}_emblem.png`, 24×24: a fanged cave mouth / a headstone with a bell / a pick over a pit-head. Used in place of the emoji (keep the emoji as `GameIcon`'s fallback).
- **Grave mound** `assets/images/fight/grave_mound.png`, the size of an enemy token's icon: a low earth mound with a tilted wooden marker.
- **Iron ore** `assets/icons/materials/iron-ore.png` in the item icons' style and size (look at `assets/icons/relics/` and `rpg/`): a rough chunk of dark rock with iron-red veins.
- Wire them in `src/content/ui.ts` (`mapArt.rubble`, `fightArt.mound`) and on each `LocationDef.art`.
- **Check it:** screenshot the Set Out panel (all three cards, one locked), the map in each location, a cemetery fight with a mound, and a mine fight with a sapper winding up. Include the new sprites at 4× in your report.

## 7. Pixel effects

Add a `dungeonFx` block in `src/content/fx.ts` (names, never inline), with new `fxEffects` entries in the game's palettes (never the library's colours), each with a fixed `seed`, `ptPerPx: 1` for fight and map effects, a `still` for loops, then `npm run fx:bake` and commit the sheets and `fx.generated.ts`. Reuse a baked effect when it fits. Starting point (adjust if something reads better, and say so):

| Name | pixelfx id | Palette | When |
|---|---|---|---|
| `grave-wisp` (loop) | `fire/spirit-flame`, small (`downsample: 2`), 8 fps | `bile` | Over a waiting mound |
| `undead-rise` | `spawn/summon-rise` | `ash` | A mound rises |
| `undead-burn` | `spawn/dissolve-burn` | `flame` | Finished by fire |
| `undead-rest` | `spawn/soul-rise` | `brass` | Finished by Faith or Holy water |
| `consecrate` | `holy/blessing` | `brass` | Holy water used (over the party), then `undead-rest` on each mound |
| `bell-toll` | `holy/halo` | `ash` | The Toll lands, over the Sexton |
| `fuse` (loop) | `fire/candle`, cropped to the flame, `downsample: 2` | `flame` | On a sapper during its Lit charge |
| `charge-blast` | `explosions/dirt-explosion` | `ember` | The charge lands on the party, or on the enemy side |
| `light-fuses` | `lightning/spark-arc` | `brass` | The Blastmaster's event, on each sapper |
| `engine-steam` | `explosions/smoke-bomb` | `ash` | The Old Engine's enrage, once |
| `dig-through` | `explosions/dirt-explosion`, small | `ash` | Rubble dug, on the door; then the existing torch flicker |
| `cave-in` | `impacts/heavy-landing` | `ash` | A cave-in trap, on the room; then `mapFx.torchLow` on the torch chip |
| `grave-fog` (loop) | `weather/fog`, 6 fps | `ash` | Cemetery map, along the panel's lower edge |
| `mine-drip` | `water/drip` | `ash` | Mine map, at a random visited room every 4–8 s |
| (reuse) `nav-glint` | | | A location unlocked: once over its card |

Rules: everything through `PixelFx` / `useFxQueue`; under reduced motion one-shots don't play and loops hold their `still` (or nothing); ambience pauses when the screen isn't focused (`useScreenFocused`); effects sit behind text and buttons; nothing replays after an app restart (the unlock glint reads `seenUnlocks`). Extend `fx.test.ts` so every `dungeonFx` name exists in the baked table.

## 8. Stages (one commit each)

1. **Content and templates:** locations, pools, enemies, items, templates with the reachability test. Both locations playable as plain dungeons, unlocked for now behind a dev flag.
2. **The restless dead** (§2) with its tests.
3. **The mine's rules** (§3) with their tests.
4. **Unlocks, profile, loot, ore** (§4, §5) and the v7 migration.
5. **Screens and art** (§6).
6. **Pixel effects** (§7).
7. **Tuning:** run `scripts/pace` (see `doc/design/per-character-clocks-balance.md` for how it was used) for the cemetery with a caves-style squad (no Faith, no fire) and a squad with a Cleric and Ember oil, and for the mine with level 3–5 parties in tier 1 and tier 2 gear. Targets: in the cemetery, the prepared squad's fights run like the caves' (median ~30 s), the unprepared one's about 40% longer; the mine's fights about 20% longer than the caves' with tier 2 gear and a boss that a prepared level 4 squad beats about 60% of the time. Adjust the three `S` factors and the restless numbers, and report what you changed and the before and after.

## 9. Don'ts

- Don't change the Gnawing Caves, PQ's pools, or `simulateRun`'s results.
- Don't make rubble ever required to reach the keys or the boss.
- Don't let a restless enemy rise more than `times`, or a summon chain run away (respect `maxSummons`).
- Don't add the Forge, or any use of ore beyond selling it. Ore's real use is designed separately.
- Don't put numbers inline, don't add dependencies, and don't reuse or recolour existing art for the new sprites.

## 10. Report

What you built per stage, the decisions you made where this brief was open (the tally of risen kills, any template fix, the map view with a top entrance, palette additions), the test results, the screenshots, the tuning table, and anything you think should change in the design.
