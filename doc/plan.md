# Pocket Mercenaries: phase 1 plan

Phase 1 is a playable vertical slice: pick 3 heroes, set the squad, explore one cave location room by room, fight in real time, bank or lose the loot. Game rules live in pure TypeScript under `src/game/` and are unit-tested. Pocket Quartermaster (PQ, `../pocket-quartermaster`) is the source for combat and content. PQ itself is never modified.

## 1. Scaffold

Same stack as PQ: Expo ~58.0.22, React Native 0.88.1, React 19.3, Expo Router (typed routes), Zustand 5 persisted to AsyncStorage, TypeScript ~6.0, Jest 30 with `@swc/jest`, `eslint-config-expo` flat config, `seedrandom`.

- Copied from PQ: `tsconfig.json` (`@/*` → `src/*`), `eslint.config.js`, `.nvmrc`, the Jest projects (`logic` on node with swc for `src/game` and `src/content`; `app` on `jest-expo` for screens, components and store), `jest.setup.ts`, the `test`, `typecheck` and `lint` scripts.
- Left out: MapLibre, location, notifications, sensors, task manager, pager view, clipboard, geohash/pbf and the `perf` and `sim` Jest projects.
- `app.json`: portrait, light, new name, slug, scheme and Android package (`com.barrywype.pocketmercenaries`). Plugins: `expo-router` only.
- `AGENTS.md` carries over PQ's rules: fetch the versioned Expo docs first, `npx expo install` for packages, Expo Router conventions, no hand-edited `android/`, the font/emoji rule (`IconLabel`, with the `noMixedEmojiText` test), the checks before each commit, and the save-migration rule (from the first public build on). PQ's note about delegating to a Mistral agent doesn't carry over.
- English only in phase 1. Strings stay in `src/content/` so i18n can come back later. PQ's `fr/` files and `i18n/` aren't copied.

## 2. What gets copied from PQ

| Module | Copied | Cut |
| --- | --- | --- |
| `game/generation/rng.ts` | As is | – |
| `game/expeditions/simulate.ts` | `PartyMember`, `HeroState`, `EnemyState`, `prepareSimulation`, the fight closure (hits, crits, armour, elements, specials, family hooks, targeting, dots/hots/summons, potions), the threat penalties that act in a fight | Hunger and meals, elixirs-at-start, chapel blessing, boss weakness items, relics, trinket effects, traveller/locals/event/cache/obstacle steps, overnight and Sanctum options, `guaranteed`/`optIn`, the run-level step loop (replaced by rooms) |
| `familyEffects.ts`, `tally.ts` | All family hooks; tally (powers the run summary's "who did what") | `log.ts` (PQ's written run report): the fight screen shows per-round events instead |
| `content/heroes.ts`, `traits.ts`, `abilities.ts` | All classes (later phases need them), with `poolTier` replaced by a `baseClass` flag on the 6 base classes | `supplyLines` trades and PQ's rotation/tavern weighting |
| `content/specials.ts`, `classSpecials.ts`, `game/team/specials.ts` | All of them, plus a `target` field on each effect (see §3) | – |
| `content/families.ts`, `game/families/`, `content/threats.ts`, `game/threats/{answers,score,penalties,signatures}.ts` | Families, tag counting, threat scoring and penalties | Restrictions, opportunities, patrol and place tables, `suggest`, `coverage`, `readiness` |
| `content/enemies.ts`, `difficultyFactors.ts`, `chainFactors.ts`, `game/enemies/tags.ts` | Mobs and bosses of tiers 1–2 with their factors. Tier 3–5 data comes along if it ports without its place/patrol imports; otherwise it waits | Sanctum, place-fight and patrol enemies |
| `content/dungeons.ts`, `chains.ts` | Read as enemy pools per location: Rat Cellar and Goblin Warren feed the cave | Durations, XP and gold curves for timed runs, rotation |
| `content/equipment.ts`, `gear.ts`, `affixes.ts`, `items.ts`, `game/elements.ts`, `game/gear/`, `game/team/{team,stats,health}.ts` | Weapons, armour, off-hands, helmets, affixes, rarities, `make.ts` for drops, hero stats and growth, consumables | Forging, recipes, materials, blueprints, salvage, work tools, trinkets, relics, guild bonuses, uniques |
| `theme.ts`, `components/` | `Text`, `Button`, `IconLabel`, `HpBar`, `Panel`, `Sheet`, `Row`, `GemSocket`, `FamilyTag`, `ThreatChip`, `EnemyTags`, `SpecialLabel`, `GameIcon`, `Tip`, `AffixLines`, `GearDetails`, `ClassSummary`, `RecruitGrade` | Everything map, supply, forge, quest and patrol related |
| `assets/` | `fonts/`, `licenses/`, the class, gear, consumable, family and enemy icons the copied content `require`s | Map sprites, pickups, foliage |

`game/types.ts` (1,182 lines) is trimmed to the types the copied modules use. `content/lookup.ts` becomes a smaller lookup over the copied content. PQ's `prepareParty` (which read the save) is replaced by `partyMember(roster, hero, hp)` in `game/team/team.ts`, checked against PQ's own output for a reference team. PQ's tests come along for every module copied, minus the cases for cut features. The tests that read `doc/design/*.csv` bring the CSVs they read.

## 3. The steppable fight

### How it gets there

The fight closure inside `runPrepared` holds all of its state in local variables. It becomes steppable in three commits, each with tests passing:

1. **Port as is.** Copy the simulator with the cuts above and keep `simulateRun` working on fight, trap and boss steps. Record golden results from PQ: a script runs PQ's own `simulateRun` from PQ's folder (nothing in PQ changes) for about 20 seeds over Rat Cellar and Goblin Warren with 3 reference parties, keeping seeds whose runs use only those step kinds. The result is in `src/game/expeditions/__fixtures__/pq-runs.json` (96 runs, tested by `pqRuns.test.ts`). Test: the port gives the same outcome, rounds, HP and damage per hero.
2. **Split into rounds.** Turn the fight into a generator function that yields after every round and receives the next round's player actions. `simulateRun` drives it with every hero on Auto and no other input. The golden test is the regression test the brief asks for: Auto and no input give PQ's outcome.
3. **Add player inputs and formation**, with the rules below. With every hero in the front row and every hero on Auto, the golden test still passes.

### API (`src/game/fight/`)

```ts
type Row = 'front' | 'back';

type FightHero = {
  member: PartyMember;     // stats, gear, special, consumable, as in PQ
  hp: number;              // carried in from the run
  row: Row;
  auto: boolean;           // fire special and consumable on their old triggers
  specialRunUsed: boolean; // per-run specials spent earlier in the run
  consumableCharges: number;
};

type RoomFight = {
  enemies: (MobDef | BossDef)[];
  isBoss: boolean;
  threats: { id: ThreatId; level: number }[]; // as PQ briefings
  tier: number;
};

type PlayerAction =
  | { kind: 'special'; heroId: string; target?: TargetRef }
  | { kind: 'consumable'; heroId: string; target?: TargetRef }
  | { kind: 'focus'; enemy: number | null }
  | { kind: 'row'; heroId: string; row: Row }
  | { kind: 'auto'; heroId: string; on: boolean };

type TargetRef = { side: 'enemy' | 'hero'; index: number };

function createFight(party: FightHero[], room: RoomFight, seed: string, rules?: FightRules): FightState;
function step(state: FightState, actions: PlayerAction[]): { state: FightState; events: FightEvent[] };
function view(state: FightState): FightView; // plain data for the screen: HP, rows, focus, hints, uses left
function outcome(state: FightState): FightOutcome | null; // null while it runs: who stands, HP, uses spent, tally
function replay(party, room, seed, inputs: { round: number; actions: PlayerAction[] }[]): FightState;
```

- **`FightState` is an opaque in-memory handle.** It holds the generator, the RNG streams and the live hero and enemy states. `step` advances it by one round and returns the same handle. Fights are never saved, since the game saves between rooms, so nothing here needs to be serialisable. The record that matters is the input log `(round, actions)`, and `replay` rebuilds any fight from it. The screen keeps the handle in a ref and renders `view(state)`.
- **Actions apply at the start of the next round**, before the dots and hots tick. They apply in a fixed order: auto toggles, rows, focus, consumables, specials, then the hero order within each kind.
- **Events** are the existing log entries, plus `hit`, `heal`, `ko`, `special`, `consumable`, `row`, `focus`, with hero and enemy indexes. The screen animates one round's events across the ~1 s tick.
- **RNG streams**, one set per room seed:
  - `createRng(seed)` for combat: fortune, crits, enemy targeting.
  - `createRng(seed + '|specials')` for player actions: specials, whether manual or Auto, and consumables. This is PQ's existing specials stream, so the golden runs line up.
- **Fortune** is drawn once per room from the combat stream, PQ's first draw.

### Player inputs

- **A played special is an extra action.** Pressed by hand, it fires at the start of the round and the hero still attacks that round. On Auto, it fires on its trigger mid-round as in PQ, where a strike replaces the attack. The hits of a played special or consumable roll on the specials stream, so the enemies' rolls stay as they were.
- **Special.** Each special's old trigger becomes `hint(state, hero)`, a pure check the UI reads to make the button glow. With Auto on, the special fires on the trigger as in PQ, mid-round included (damage and knock-out triggers). With Auto off, it only fires from a button press, at the start of the next round. Triggers with a chance (`heroTurn`) show as available on every round. Uses stay per fight or per run as in PQ.
- **Special targets.** Each special effect gets `target: 'enemy' | 'ally' | 'fallenAlly' | null` in `content/specials.ts`. A pressed special with a target pauses the fight until the player picks one. Auto, or no pick needed, falls back to PQ's choice. For an enemy, that's the focused enemy when one is set.
- **Consumable.** 1 charge by default and 2 for potions (`consumableCharges` in config). The Alchemist's second slot stays a healing potion. Effects run when played: heal, damage all enemies (firebomb), skip the enemies' next attack (smoke bomb), lift a stat for the rest of the fight (draughts), revive (needs a fallen ally), infuse the weapon for the rest of the fight (oils). With Auto on, the healing potion is drunk on PQ's "low HP" rule, which keeps the golden runs exact.
- **Focus target.** Normal hero attacks go to the focused enemy while it stands. Otherwise they go to the first living enemy, as in PQ. The focus clears itself when the enemy falls.
- **Formation.** Enemy targeting stays PQ's weighted draw, with each hero's weight = class `threat` × the row factor. Front is 1 and back is `backRowWeight` (0.35). Melee from the back deals `backRowMelee` (×0.6). Ranged and magic are unaffected. Family hooks that read PQ's "front hero" (`incoming.front`) read the front-row hero with the highest weight. A row swap mid-fight skips that hero's next attack. With everyone in the front row, targeting is exactly PQ's.
- **Fight length.** Config multipliers in `src/content/fight.ts`: `enemyHpScale` 1.4, `enemyDamageScale` 0.3, and on top for bosses `bossHpScale` 1.3, `bossDamageScale` 0.55. `npm run pace` prints the round distribution and the HP cost per room type. At level 1: normal fights 4–9 rounds (median 6, about a third of the party's HP), the boss a median of 13. `maxRounds` drops to 25. A fight that reaches it is a timeout: the party falls back to the room it came from.

### Run state between rooms

```ts
type RunHero = { heroId: string; hp: number; row: Row; auto: boolean; specialRunUsed: boolean; consumableCharges: number };
```

HP, per-run special uses and consumable charges carry from room to room. Per-fight uses reset. A knocked-out hero stays down until a Camp, where they come back at `campReviveHp` (25%).

## 4. Dungeon data model (`src/game/dungeon/`)

### Templates (`src/content/templates/cave.ts`)

Each template is a hand-drawn grid of 5 columns by 5 or 6 rows. A character per cell gives its zone: `.` empty, `S` start, `o` outer, `G` gatekeeper, `a`/`b`/`c` wings, `A`/`B`/`C` the wing ends (mini-bosses), `D` the boss door's antechamber, `X` boss. A list of doors joins zones. Orthogonal neighbours in the same zone connect on their own. Rooms in different zones only connect through a listed door, so the gatekeeper is a real chokepoint. Doors can be `side` (locked) or `boss` (2 of 3 keys). The cave gets 3 templates.

```ts
type Zone = 'start' | 'outer' | 'gate' | 'wingA' | 'wingB' | 'wingC' | 'antechamber' | 'boss';
type RoomType = 'start' | 'fight' | 'elite' | 'miniBoss' | 'gatekeeper' | 'trap' | 'event' | 'camp' | 'shrine' | 'cache' | 'pedlar' | 'boss';

type Room = {
  id: string;                  // "x,y"
  x: number; y: number;
  zone: Zone;
  type: RoomType;
  seed: string;                // `${runSeed}|room|${id}`
  enemies: MobId[] | BossId[]; // empty for non-fight rooms
  threats: { id: ThreatId; level: number }[];
  danger: 'safe' | 'risky' | 'deadly';
  keyFor?: 'A' | 'B' | 'C';    // wing mini-bosses
  previewEnemies: MobId[];     // the "likely" list: the room's mobs mixed with decoys from the same pool
};

type Door = { a: string; b: string; lock?: 'side' | 'gate' | 'boss' };

type DungeonMap = { locationId: string; templateId: string; seed: string; width: 5; height: 5 | 6; rooms: Record<string, Room>; doors: Door[] };
```

### Filling, seeded from the run seed

- The template is picked by seed. Each zone gets its room types from per-zone weights and quotas in `src/content/locations.ts`. The outer zone always holds at least one Camp, at most one Pedlar, and a Fight next to the start. Each wing holds one Shrine or Cache and a Camp in at least one wing.
- Enemies come from the location's pool: Rat Cellar and Goblin Warren mobs, with group sizes from PQ's encounter pools. Elites are PQ `:elite` mobs. The mini-bosses and the gatekeeper are tier 1 bosses that aren't the location's boss (Rat King or Goblin Chief, whichever isn't drawn as the boss), scaled by `miniBossScale`.
- Threats per room: 0 to 1 in the outer zone, 1 in the wings, 2 for the boss, at level 1 or 2. They're drawn with PQ's tier 1 threat weights from the families that tier 1 enemies carry (Beasts, Darkness, Poison, Traps).
- The danger band is the share of 12 seeded fights the squad wins as it stands (HP, consumables, boons), with Auto on. It's worked out whenever the map is shown.

### Exploration rules, all pure, on `RunState`

```ts
type RunState = {
  version: 1;
  seed: string;
  map: DungeonMap;
  visited: string[];
  at: string;                  // current room
  torches: number;             // starts at 12
  darkness: number;            // extra Darkness threat level once torches run out
  keys: ('A' | 'B' | 'C')[];
  gateBeaten: boolean;
  opened: string[];            // side doors opened
  heroes: RunHero[];
  boons: Boon[];               // shrines: run-only family tags or stat lifts
  loot: LootDrop[];            // unbanked
  log: { roomId: string; inputs: { round: number; actions: PlayerAction[] }[] }[];
  status: 'exploring' | 'won' | 'left' | 'wiped';
};
```

- `knowledge(run, watchLevel)` → per room `visited | discovered | dark` plus its preview. Discovered means next to a visited room through a door the party can pass or see (locked doors show as locked). Watch 1 gives exact previews. Watch 2 also reveals rooms 2 steps out.
- `canEnter(run, roomId)` holds for any discovered, reachable room. Moving through visited rooms is free.
- `enterRoom(run, roomId)` burns 1 torch, or raises `darkness` by 1 once there are none left. Darkness is added to the room's Darkness threat. It returns what the room asks for: a `RoomFight`, a trap check, an event choice, a camp, and so on.
- `resolveRoom(run, roomId, result)` applies HP, uses, loot, keys and the gate, marks the room visited, and checks for a wipe.
- Side doors open with Cunning (Traps answered at the door's level) or a lockpick consumable. The boss door opens with 2 keys.
- `leave(run)` banks the loot. A wipe marks the heroes injured for 1 run and drops the unbanked loot; levels and gear stay. Beating the boss banks and ends the run.

### Required generator tests, over 500 seeds per template

The boss is reachable. Each wing's key room is reachable once the gate is open, without needing any key. The gatekeeper separates the outer zone from the deep half. Room counts are 16 to 24. Every room has a seed. The same seed gives the same map.

### Non-fight rooms in phase 1

- **Trap:** PQ's trap wounds when Traps isn't answered.
- **Event:** 3 small hand-written events, each with 2 choices.
- **Camp:** heal `campHeal` (50%), refill consumables, revive the fallen. A reserve swap waits for the Barracks.
- **Shrine:** pick 1 of 2 boons.
- **Cache:** gold and gear.
- **Pedlar:** buy a potion or a lockpick with run gold.
- **Elite and mini-boss:** pick 1 of 3 rewards.

## 5. Screens (`src/app/`)

| Route | What it shows |
| --- | --- |
| `index` | New game when there's no save: pick 3 of 6 offered base-class heroes. Otherwise the hall: roster, Start run, the free recruit after the first run |
| `location` | The cave: its enemy families and threats |
| `squad` | 3 heroes, front/back rows, consumable per hero, Auto toggles |
| `run/map` | The 5×5 or 5×6 grid with fog, previews (type icon, enemy tags, threat sockets, danger band), torches, keys, Leave |
| `run/fight` | Top half: heroes on the left, enemies on the right, HP bars, dashed ring on the focus. Bottom half: a row per hero with special (glows on its hint) and consumable. Top bar: room, torches, pause, 1x/2x. Drag a hero across to swap rows |
| `run/room` | Trap, event, camp, shrine, cache, pedlar and reward screens |
| `run/summary` | Won, left or wiped, loot banked, the tally |

**Hero offer.** 6 heroes, 1 of each base class (Warrior, Ranger, Fire mage, Cleric, Thief, Scholar), each in a tier 1 starter kit. Class tags alone cover only 3 threat families: Faith, Cunning and Watch. The starter kits add Wild, Venom, Breaker or Warding through PQ's tier 1 weapons, armour and helmets, so the offer covers at least 4 threat families. A test checks this over 500 seeds.

The **fight clock** is a `setInterval` in the screen calling `step` every `1000 / speed` ms, stopped while paused or while picking a target.

## 6. Saving

- One Zustand store, `src/store/gameStore.ts`, persisted to AsyncStorage with `version: 1`. It holds the profile (roster, stash, gold, runs played, the free recruit claimed) and `run: RunState | null`.
- The store writes on every change: after each room, each squad change, and during a fight its input log and the round reached. The root layout waits for the save to load before drawing.
- A run in progress reopens on `run/map`. A fight in progress also saves its input log on every action. On resume it is replayed and comes back paused at the same round.

## 7. Steps and commits

1. Scaffold (app boots to a placeholder, checks pass).
2. Port content and the simulator as is, with PQ's tests and the golden PQ runs.
3. Steppable fight: generator split, then inputs and formation, then pace tuning.
4. Dungeon: templates, generator, exploration rules, reachability tests.
5. Screens, one commit per screen group: hall and new game, squad and location, map, fight, rooms and summary.
6. Save and resume.

Each commit has `npm test`, `npm run typecheck` and `npm run lint` passing. Nothing gets pushed.

## 8. Tuning points (all in `src/content/`)

| Setting | Start value | File |
| --- | --- | --- |
| Round length | 1000 ms at 1x, 500 ms at 2x | `fight.ts` |
| `maxRounds` | 25 | `fight.ts` |
| `enemyHpScale`, `enemyDamageScale`, `bossHpScale`, `bossDamageScale` | 1.4, 0.3, 1.3, 0.55 (measured with `npm run pace`) | `fight.ts` |
| `backRowWeight` | 0.35 | `fight.ts` |
| `backRowMelee` | ×0.6 | `fight.ts` |
| Row swap cost | the hero's next attack | `fight.ts` |
| `consumableCharges` | 1, potions 2 | `fight.ts` |
| Starting torches | 12 | `locations.ts` |
| Darkness per room without a torch | +1 | `locations.ts` |
| Rooms per map | 16–24 (from the template) | `templates/cave.ts` |
| Room type quotas per zone | outer: 1–2 camps, ≤1 pedlar, 1–2 traps, 1 event; wings: 1 shrine or cache each, 1 camp across them | `locations.ts` |
| Threats per room | outer 0–1, wings 1, boss 2; levels 1–2 | `locations.ts` |
| Danger band | share of 12 simulated fights won: safe ≥ 90%, risky ≥ 60%, else deadly. A fresh level 1 squad rates the boss safe, so the boss may need to be tougher | `locations.ts` |
| `miniBossScale`, gatekeeper scale | 0.7, 0.8 of a tier boss | `locations.ts` |
| Keys for the boss door | 2 of 3 | `locations.ts` |
| `campHeal`, `campReviveHp` | 50%, 25%. The antechamber before the boss is always a camp | `locations.ts` |
| Wipe injury | 1 run | `roster.ts` |
| Elite and mini-boss rewards | pick 1 of 3 | `loot.ts` |
| Starting gold, pedlar prices | 0; potion 15, lockpick 10 | `loot.ts` |
| Fortune | PQ's ±25%, once per room | `fight.ts` |

## 9. Decisions (2026-11-29)

1. **Folder:** the project lives in `/Users/clovis/server/pocket mercenaries`, space included.
2. **App killed mid-fight:** the fight's input log is saved on every action. On resume, the fight is replayed from it and comes back paused at the round where the app died.
3. **Auto toggle:** one toggle per hero covers the special and the healing potion, both on PQ's triggers.
4. **English only** in phase 1.
