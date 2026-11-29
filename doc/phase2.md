# Phase 2 plan: blind dungeon, between-runs store, small room set, character sheet, player-driven abilities

Decisions of 2026-11-29, after playing phase 1. Each item: what it is now (file refs), what changes, which tests move. Game rules stay pure TS under `src/game/` with tests next to them; numbers in `src/content/`.

## 0. What stays

The steppable fight (`src/game/fight/fight.ts` on PQ's simulator), the input log + replay, save-after-every-room, the squad/formation, threats and family answers, gear/affixes/loot, the boss win condition. PQ (`../pocket-quartermaster`) is still never edited.

## 1. No stores during exploration; a store between runs

Now: a `pedlar` room sells potion charges and lockpicks for run gold mid-run (`Pending.kind: 'pedlar'`, `buy`/`closeRoom` in `src/game/dungeon/run.ts`, the pedlar panel in `src/app/run/room.tsx`, `lootRules.pedlar` in `src/content/locations.ts`, lockpicks in `RunState`).

Change:

- Remove the `pedlar` room type everywhere (see §3), the `buy`/`closeRoom`/`Pending 'pedlar'` path, `run.lockpicks`, and the pedlar panel in `run/room.tsx`.
- New route `src/app/shop.tsx`, reached from the hall (`src/app/index.tsx` gets a "Store" button). It sells consumables for **banked** gold (`profile.gold`): the whole `slot: 'consumable'` catalogue of `src/content/items.ts`. Prices live in a new `src/content/shop.ts` (e.g. minor potion 15, firebomb 20, revival draught 40 — start values, tuned later).
- `buyItem(profile, itemId)` in `src/game/profile.ts` + test: refuses when gold is short, moves gold → `profile.consumables`. Consumables are then equipped to heroes from the character sheet (§4) or the squad screen, as today.
- The store also sells **lockpicks** (locks stay, see §3): new `profile.lockpicks: number`, bought through `buyItem(profile, 'lockpick')` at a price in `src/content/shop.ts`. `startRun` seeds `run.lockpicks` from the profile and `bankRun` adds the run's leftovers back, so the run-side rule `openDoor(..., 'lockpick')` is untouched.

## 2. The dungeon is blind

Now: `knowledge()` (`src/game/dungeon/run.ts`) marks rooms `visited | discovered | revealed | dark`; the map (`src/app/run/map.tsx`) draws every room cell (dark ones as black squares, so the whole layout leaks), plus doors between known cells, and a tapped room shows its type icon, enemy preview (`preview()`, the `decoy` field), threat sockets and a simulated danger band (`danger()`, 12 auto-fights per room).

Change:

- `knowledge()` returns only `visited | frontier | dark`: `frontier` = next to a visited room through any door (locked or not — you see there is a way on, not what waits). No Watch-based reveals; Watch still answers threats in fights, it just no longer sees through walls.
- `map.tsx` renders only `visited` and `frontier` cells — dark cells and their doors are not drawn at all, so the layout itself is hidden. Frontier cells show a `❓` and are tappable only to see "a way on" (locked or open) + Enter. Once a room is visited, its type icon shows.
- Delete `preview`, `RoomPreview`, `danger`, the `decoy` field on `Room`, and `watchLevel`'s map use. The room sheet (`RoomSheet` in `map.tsx`) shrinks to: locked/open state, Enter. No enemies, threats, or danger before entering.
- Tests: rewrite the "fog of war" block in `src/game/dungeon/run.test.ts` (frontier only, rest dark, no leak of type/enemies), update the map test in `src/__tests__/screens.test.tsx`.

## 3. Room types: loot, fight, trap, nothing

Now `RoomType` has 12 values (`src/game/dungeon/types.ts`): start, fight, elite, miniBoss, gatekeeper, trap, event, camp, shrine, cache, pedlar, boss — filled by zone quotas in `src/game/dungeon/generate.ts` + `mapRules` in `src/content/locations.ts`.

Change — `RoomType` becomes:

```ts
type RoomType = 'start' | 'fight' | 'loot' | 'trap' | 'nothing' | 'boss';
```

- `generate.ts`: `S` → start, `X` → boss. The gatekeeper `G` and the wing ends `A/B/C` become `fight` rooms keeping their `scale` (0.85 / 0.75); the wing ends keep `keyFor`, so the boss door's keys still come from beating them. Side dead-end rooms become `loot`. All other outer/wing cells are drawn from new per-zone weights in `mapRules`, e.g. outer `{ fight: 4, loot: 2, trap: 1, nothing: 2 }`, wings `{ fight: 3, loot: 1, trap: 1, nothing: 1 }`. A fight next to the start stays guaranteed. `Room` loses `decoy` and `eventId` but keeps `keyFor`. Threats stay as they are (fights and traps carry them).
- Locks stay (decided 2026-11-29): side doors (`lock: 'side'`) open with Cunning or a lockpick, the boss door (`lock: 'boss'`) with `runRules.keysForBoss` keys from the wing-end fights. `passable`, `openDoor`, `openings`, `lockedDoor`, `RunState.keys`/`opened`/`lockpicks` and the door-opening UI are unchanged — only the pedlar goes away, and lockpicks are bought at the store (§1).
- `run.ts` `enterRoom`: `fight`/`boss` → pending fight as today; `trap` → `sprung` as today; `loot` → roll its contents immediately (`lootRoom(room, tier)` in `src/game/dungeon/loot.ts`: gold always, gear by `lootRules.lootGearChance`, a consumable by chance — weights in `lootRules`) and set `pending: { kind: 'loot', roomId, finds }`; `nothing`/`start` → just visited. Remove the camp/shrine/event/pedlar branches, `Boon`, `shrineBoons`, `chooseEvent`, `pickReward`, `pickBoon`, `Reward`, and the `reward`/`boon`/`event` pending kinds.
- `src/content/roomEvents.ts` is deleted (events are out of the small set).
- `run/room.tsx` then only renders the `loot` pending (what was found + "Continue" via a generalized `closeRoom`) — or loot just lands in `run.loot` with a line on the map screen; recommendation: keep the small `loot` pending so the player sees what they found.
- `src/content/ui.ts` `roomLooks` gets the 6 types. `Pending` shrinks to `fight | loot`.
- Consequence to note: with no camps, the fallen stay down for the rest of the run unless a revival draught or a resurrection-type active brings them back — which is exactly what §5 makes a player choice.
- Tests: `generate.test.ts` rewritten around the new quotas (every room one of the 6 types, boss reachable, same seed same map, 500 seeds/template); `run.test.ts` drops camp/shrine/event/pedlar/reward/key tests, adds loot-room and nothing-room tests.

## 4. Character sheet and inventory

Now: heroes are only summarized by `HeroCard` (`src/components/HeroCard.tsx`) on the hall/squad screens — class, level, family tags, special, a stat line. Gear exists (`Roster.gear` is the stash, `hero.equipment` holds uids) but there is no way to equip a looted piece to a hero or see the stash; only consumables can be swapped (`equipConsumable` in `src/game/profile.ts`).

Change:

- New route `src/app/hero.tsx?id=<heroId>`: the character sheet, reachable by tapping a hero on the hall and on the squad screen. It shows:
  - class, level, XP, computed stats from `heroStats` (HP, Power, Magic, Armour, Resistance, Evasion, Speed, Crit, Luck);
  - **Passive** — the hero's trait (`traitById[hero.trait]`: name + description); **Active** — the special (`specials[hero.special]`: name + description), labelled as player-activated (§5);
  - equipment slots (weapon, armor, helmet, offhand, consumable, potion for the Alchemist), each showing the equipped piece (`gearName` + rarity + affixes) and a "change" action listing the stash pieces that fit the slot;
  - the inventory: every un-equipped piece in `roster.gear` plus the `profile.consumables` stock — this is where loot shows up after a run (`bankRun` already moves `run.loot.gear` into `roster.gear`).
- `src/game/profile.ts`: add `equipGear(profile, heroId, slot, uid | null)` + test — sets `hero.equipment[slot]`; the piece must exist in the stash and fit the slot (`itemById[piece.itemId].slot === slot`); the replaced piece simply stays in the stash (the stash is `roster.gear`, equipped pieces are only referenced by uid, so equip/unequip is just changing the uid). `equipConsumable` already covers the consumable/potion slots.
- Screens test: add a sheet + equip flow case in `src/__tests__/screens.test.tsx`.

## 5. One passive, one active — like PQ

Now: a hero's passives are the class's `abilities` plus their trait's effects merged invisibly (`heroAbilities` in `src/game/team/team.ts`), and the one active is `hero.special`. PQ's model is exactly one trait (passive) + one special (active) per hero — which is what we have; what's missing is that the sheet says so (done in §4: trait = Passive, special = Active). Decided 2026-11-29: the passive is the rolled trait, no pick-at-recruitment for now — no data change needed.

## 6. Abilities and consumables fire only when the player presses them

Now: each hero has an `auto` flag (`RunHero.auto`, `SquadSlot.auto`, `FightHero.auto`, `PlayerAction { kind: 'auto' }`, default on). With auto on, the engine fires the special on its trigger mid-round (`turnSpecial`, the `fightStart` loop, the `bossFirstTurn` loop, `damageTriggers` in `src/game/expeditions/simulate.ts`) and drinks the healing potion at low HP (the `hero.auto && ... low()` block). That's why Resurrection "happens by itself" — `allyKnockedOut` fires it automatically.

Change:

- Remove `auto` everywhere: `RunHero`, `SquadSlot` (`src/game/dungeon/types.ts`, `run.ts startRun`), `FightHero`/`FightView` (`src/game/fight/fight.ts`), `HeroState.auto` and the `auto` player action in `simulate.ts`, the Auto toggle on the squad screen (`src/app/squad.tsx`) and the Auto/Hand button on the fight screen (`src/app/run/fight.tsx`).
- In `simulate.ts`, delete every auto-firing path: the low-HP potion drinks, `turnSpecial`'s auto fire, the `fightStart` and `bossFirstTurn` loops, the `allyKnockedOut`/`hpBelow`/`firstHit`/`betweenFights` firings in `damageTriggers` and the between-fights block. Manual firing via `applyActions` (`special`/`consumable` actions, with target picking) is untouched.
- Delete `hint()` as well (decided 2026-11-29): nothing in the engine reads the trigger anymore, so the fight screen shows buttons as ready/spent only — no glow. Remove `specialHint` from `FightView` and the glow style in `src/app/run/fight.tsx`. The trigger survives only in the special's description text.
- Since no button hints anymore, the first fight of a new player gets a one-time tutorial overlay — a `profile.seenTutorial` flag in the save, set when dismissed — explaining that specials and consumables fire only when pressed. No other in-game explanation of abilities.
- RNG note: specials and consumables already roll on the `seed + '|specials'` stream and player actions never touch the combat stream, so removing the auto draws keeps fights deterministic per input log; only the outcomes change.
- Golden-test fallout: `pqRuns.test.ts` asserts "Auto + no input reproduces PQ's golden runs" — that invariant dies with auto. Replace it with determinism tests: same seed + same input log → same outcome (`replay` equals live), and a no-input fight is stable across replays. The expedition tests that rely on auto-firing specials (`familyTestHelpers`, `specials.test.ts`, the `family*` tests) are reworked to fire specials explicitly through player actions (or by calling the fire path directly where the test is about the effect, not the trigger).
- `danger()` (removed in §2) was the other auto consumer.

## 7. Save version

`RunState` changes shape (room types, no boons, pending shrinks) and `SquadSlot` loses `auto`; `Profile` gains `lockpicks` and `seenTutorial`. Bump `SAVE_VERSION` in `src/store/gameStore.ts` to 2 and add `src/game/migrations.ts` with a pure, tested `migrate` step v1 → v2: keep `offer` and `profile` (strip `auto` from `profile.squad` slots, add `lockpicks: 0` and `seenTutorial: false`), set `run: null` — an in-progress run of the old room types can't be converted, and pre-first-public-build a reset is allowed (AGENTS.md). Wire it via zustand's `migrate` option. Test each step with a v1-shaped save fixture (`src/game/migrations.test.ts`, app project or logic project per where it lives).

## 8. Order of work (one commit each, `npm test` + `typecheck` + `lint` green)

Executed order (each step committed with green `npm test` + `typecheck` + `lint`):

1. Room types + generation + run rules + blind `knowledge` (logic + tests) — §3, §2 logic, D1.
3. Remove auto firing in the engine + rework expedition tests — §6 (done before the migration so v2 can strip `auto`).
2. Save migration v1→v2 — §7.
4. Screens: blind map, loot-only room screen, fight screen without Auto and without hint glow, plus the one-time first-fight tutorial — §2, §3, §6.
5. Character sheet + inventory + `equipGear`/`equipConsumable` — §4, §5 display.
6. Store screen + hall/squad wiring; no pedlar during runs — §1.

## 9. Decisions

All decided 2026-11-29:

- **Locks stay:** side doors open with Cunning or a lockpick, the boss door with 2 of the 3 keys dropped by the wing-end fights; lockpicks are bought at the between-runs store, not from a pedlar.
- **Passive = the rolled trait:** each hero's passive is the trait they roll at recruitment (PQ-like); no pick-at-recruitment for now.
- **Loot rooms:** always gold, plus a chance of a gear piece and/or a consumable (weights in `lootRules`).
- **No hint glow:** special buttons show only ready/spent; the engine no longer reads triggers. A one-time tutorial on the first fight is the only explanation that abilities and consumables fire when the player presses them.
